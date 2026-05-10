"""
Recommender Agent — Suggests similar repos based on starred collection.

Analyzes the user's starred repos to:
- Find patterns in their interests
- Suggest repos they haven't starred yet
- Identify "hidden gems" (low stars but high quality)
- Find trending repos in their interest areas
- Detect knowledge gaps in their collection

Saves progress after each recommendation batch.
"""

from __future__ import annotations
import json
import logging
import time

from ..core.orchestrator import BaseAgent, AgentTask, AgentResult
from ..providers.manager import AIMessage

logger = logging.getLogger(__name__)

RECOMMEND_SYSTEM_PROMPT = """You are an expert GitHub curator who helps developers 
discover amazing open-source projects. You analyze a developer's starred repos 
to understand their interests and suggest new repos they'd love.
Always respond with valid JSON only."""

RECOMMEND_PROMPT = """Based on this developer's GitHub starred repositories, 
suggest new repositories they would likely enjoy.

Their starred repos summary:
- Total starred: {total}
- Top languages: {languages}
- Top topics: {topics}
- Categories they like: {categories}
- Sample repos they starred: {sample_repos}

Return ONLY this JSON:
{{
  "user_profile": {{
    "primary_interests": ["interest 1", "interest 2", "interest 3"],
    "skill_level": "beginner|intermediate|advanced|expert",
    "focus_areas": ["area 1", "area 2"],
    "developer_type": "e.g., 'Full-stack developer focused on AI/ML'"
  }},
  "recommendations": [
    {{
      "full_name": "owner/repo-name",
      "reason": "Why this matches their interests",
      "category": "AI/ML|Web Dev|etc",
      "estimated_stars": 5000,
      "why_they_missed_it": "Possible reason they haven't starred it yet"
    }}
  ],
  "knowledge_gaps": [
    {{
      "area": "e.g., 'Testing frameworks'",
      "suggestion": "They should explore X because...",
      "example_repos": ["owner/repo1", "owner/repo2"]
    }}
  ],
  "collection_insights": {{
    "strengths": ["What their collection is great at"],
    "diversity_score": 7,
    "recency_score": 8,
    "quality_score": 9,
    "overall_assessment": "Brief assessment of their collection"
  }}
}}"""


class RecommenderAgent(BaseAgent):
    """
    Recommends new repos based on user's starred collection.
    Uses AI to understand user interests and suggest relevant repos.
    """

    name = "recommender"
    description = "Suggests similar repos and analyzes user's developer profile"

    async def run(self, task_or_repos, summaries=None):
        """Dual interface: run(AgentTask) or run(repos, summaries) → dict."""
        if not isinstance(task_or_repos, AgentTask):
            return await self._generate_recommendations(task_or_repos, summaries or {})
        return await self._run_task(task_or_repos)

    async def _run_task(self, task: AgentTask) -> AgentResult:
        repos = task.payload["repos"]
        categories = task.payload.get("categories", {})
        session_id = task.payload.get("session_id", "")
        task_id = "recommend_all"
        t0 = time.monotonic()

        # Resume check
        if self.pm.is_task_completed(session_id, task_id):
            cached = self.pm.get_task_result(session_id, task_id)
            logger.debug("⏭ Skipping recommendations (already done)")
            return AgentResult(
                task_id=task.task_id,
                agent_name=self.name,
                success=True,
                data=cached,
                duration_ms=0,
            )

        self.pm.start_task(session_id, task_id)

        try:
            result = await self._generate_recommendations(repos, categories)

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
            logger.error(f"Recommender failed: {e}")
            return AgentResult(
                task_id=task.task_id,
                agent_name=self.name,
                success=False,
                error=str(e),
                duration_ms=(time.monotonic() - t0) * 1000,
            )

    async def _generate_recommendations(
        self, repos: list[dict], categories: dict
    ) -> dict:
        """Generate personalized recommendations."""
        from collections import Counter

        # Build user profile from stats
        languages = Counter(
            r.get("language", "Unknown") for r in repos if r.get("language")
        )
        topics = Counter(t for r in repos for t in r.get("topics", []))
        top_langs = [lang for lang, _ in languages.most_common(5)]
        top_topics = [topic for topic, _ in topics.most_common(10)]

        # Sample repos for context
        sorted_repos = sorted(repos, key=lambda r: r.get("stars", 0), reverse=True)
        sample = [r["full_name"] for r in sorted_repos[:20]]

        messages = [
            AIMessage(role="system", content=RECOMMEND_SYSTEM_PROMPT),
            AIMessage(
                role="user",
                content=RECOMMEND_PROMPT.format(
                    total=len(repos),
                    languages=", ".join(top_langs),
                    topics=", ".join(top_topics),
                    categories=", ".join(list(categories.keys())[:8]),
                    sample_repos=", ".join(sample[:15]),
                ),
            ),
        ]

        response = await self.ai.complete(messages, max_tokens=2048, temperature=0.5)

        content = response.content.strip()
        if content.startswith("```"):
            content = content.split("```")[1]
            if content.startswith("json"):
                content = content[4:]

        result = json.loads(content)
        result["ai_provider"] = response.provider
        result["ai_model"] = response.model
        return result
