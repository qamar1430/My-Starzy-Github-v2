"""
Trend Analyst Agent — Analyzes trends in starred repos over time.

Identifies:
- Trending technologies in the collection
- Star growth patterns
- Language adoption trends
- Topic evolution over time
- Emerging vs declining technologies
"""

from __future__ import annotations
import json
import logging
import time
from collections import Counter, defaultdict
from datetime import datetime
from typing import Any

from ..core.orchestrator import BaseAgent, AgentTask, AgentResult
from ..providers.manager import AIMessage

logger = logging.getLogger(__name__)

TREND_SYSTEM_PROMPT = """You are a technology trend analyst specializing in open-source software.
Analyze GitHub repository data to identify trends and insights.
Always respond with valid JSON only."""

TREND_PROMPT = """Analyze these GitHub repository statistics and identify trends:

Language distribution: {languages}
Topic distribution: {topics}
Star ranges: {star_ranges}
Creation year distribution: {years}
Recently updated repos: {recent}
Archived repos count: {archived}

Return ONLY this JSON:
{{
  "trending_technologies": [
    {{"name": "tech name", "trend": "rising|stable|declining", "evidence": "why"}}
  ],
  "emerging_topics": ["topic1", "topic2"],
  "declining_topics": ["topic1", "topic2"],
  "technology_insights": [
    "Insight 1 about the collection",
    "Insight 2 about trends"
  ],
  "collection_health": {{
    "freshness_score": 8,
    "diversity_score": 7,
    "quality_indicators": ["indicator 1", "indicator 2"],
    "maintenance_concern": "X% of repos are archived or unmaintained"
  }},
  "predictions": [
    "Prediction about what technologies will grow in importance"
  ]
}}"""


class TrendAnalystAgent(BaseAgent):
    """
    Analyzes trends and patterns in the starred repo collection.
    """

    name = "trend_analyst"
    description = "Analyzes technology trends and patterns in starred repos"

    async def run(self, task_or_repos, summaries=None):
        """Dual interface: run(AgentTask) or run(repos, summaries) → dict."""
        if not isinstance(task_or_repos, AgentTask):
            return await self._analyze(task_or_repos, summaries or {})
        return await self._run_task(task_or_repos)

    async def _analyze(self, repos: list, summaries: dict) -> dict:
        """Direct call from pipeline — no PM interaction."""
        stats = self._compute_trends(repos)
        ai_trends = await self._ai_analyze_trends(stats, repos)
        return {**stats, "ai_analysis": ai_trends}

    async def _run_task(self, task: AgentTask) -> AgentResult:
        repos = task.payload["repos"]
        session_id = task.payload.get("session_id", "")
        task_id = "analyze_trends"
        t0 = time.monotonic()

        # Resume check
        if self.pm.is_task_completed(session_id, task_id):
            cached = self.pm.get_task_result(session_id, task_id)
            logger.debug("⏭ Skipping trend analysis (already done)")
            return AgentResult(
                task_id=task.task_id,
                agent_name=self.name,
                success=True,
                data=cached,
                duration_ms=0,
            )

        self.pm.start_task(session_id, task_id)

        try:
            # Statistical trends (no AI)
            stats = self._compute_trends(repos)

            # AI trend analysis
            ai_trends = await self._ai_analyze_trends(stats, repos)

            result = {**stats, "ai_analysis": ai_trends}

            # 💾 Save checkpoint
            self.pm.complete_task(session_id, task_id, result=result)

            return AgentResult(
                task_id=task.task_id,
                agent_name=self.name,
                success=True,
                data=result,
                duration_ms=(time.monotonic() - t0) * 1000,
            )
        except Exception as e:
            self.pm.fail_task(session_id, task_id, str(e))
            logger.error(f"TrendAnalyst failed: {e}")
            return AgentResult(
                task_id=task.task_id,
                agent_name=self.name,
                success=False,
                error=str(e),
                duration_ms=(time.monotonic() - t0) * 1000,
            )

    def _compute_trends(self, repos: list[dict]) -> dict:
        """Compute statistical trends from repo data."""
        # Using simple dictionaries is often faster than Counter for simple increments
        languages = {}
        topics = {}

        sr_0_100 = 0
        sr_100_1k = 0
        sr_1k_10k = 0
        sr_10k_100k = 0
        sr_100k_plus = 0

        years: dict[str, int] = {}
        recent = []
        archived_count = 0

        from datetime import datetime, timezone, timedelta

        now = datetime.now(timezone.utc)
        six_months_ago_str = (
            (now - timedelta(days=180)).isoformat().replace("+00:00", "Z")
        )

        # Local variable lookups are faster than instance/global lookups
        recent_append = recent.append

        for r in repos:
            # We use dict.get for safety but direct access where possible

            # 1. Languages
            lang = r.get("language")
            if lang:
                languages[lang] = languages.get(lang, 0) + 1

            # 2. Topics
            t_list = r.get("topics")
            if t_list:
                for t in t_list:
                    topics[t] = topics.get(t, 0) + 1

            # 3. Stars
            s = r.get("stars", 0)
            if s < 100:
                sr_0_100 += 1
            elif s < 1000:
                sr_100_1k += 1
            elif s < 10000:
                sr_1k_10k += 1
            elif s < 100000:
                sr_10k_100k += 1
            else:
                sr_100k_plus += 1

            # 4. Creation year
            created = r.get("created_at")
            if created:
                year = created[:4]
                years[year] = years.get(year, 0) + 1

            # 5. Recently updated
            updated = r.get("updated_at")
            if updated and updated >= six_months_ago_str:
                recent_append(r.get("full_name", ""))

            # 6. Archived
            if r.get("is_archived"):
                archived_count += 1

        # Convert back to Counter to easily use most_common
        return {
            "languages": dict(Counter(languages).most_common(15)),
            "topics": dict(Counter(topics).most_common(20)),
            "star_ranges": {
                "0-100": sr_0_100,
                "100-1K": sr_100_1k,
                "1K-10K": sr_1k_10k,
                "10K-100K": sr_10k_100k,
                "100K+": sr_100k_plus,
            },
            "creation_years": dict(sorted(years.items())),
            "recently_updated_count": len(recent),
            "recently_updated": recent[:20],
            "archived_count": archived_count,
            "total": len(repos),
        }

    async def _ai_analyze_trends(self, stats: dict, repos: list[dict]) -> dict:
        """Use AI to interpret the statistical trends."""
        messages = [
            AIMessage(role="system", content=TREND_SYSTEM_PROMPT),
            AIMessage(
                role="user",
                content=TREND_PROMPT.format(
                    languages=json.dumps(dict(list(stats["languages"].items())[:10])),
                    topics=json.dumps(dict(list(stats["topics"].items())[:15])),
                    star_ranges=json.dumps(stats["star_ranges"]),
                    years=json.dumps(stats["creation_years"]),
                    recent=stats["recently_updated_count"],
                    archived=stats["archived_count"],
                ),
            ),
        ]

        response = await self.ai.complete(messages, max_tokens=1024, temperature=0.4)
        content = response.content.strip()
        if content.startswith("```"):
            content = content.split("```")[1]
            if content.startswith("json"):
                content = content[4:]

        return json.loads(content)
