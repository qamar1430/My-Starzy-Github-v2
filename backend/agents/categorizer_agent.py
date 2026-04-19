"""
Categorizer Agent — Groups repos into semantic categories using AI.

Exposes both:
  - run(task: AgentTask) → AgentResult   (Orchestrator interface)
  - run(repos, summaries) → dict         (direct call from pipeline)
"""
from __future__ import annotations
import json
import logging
import re
import time
from collections import Counter
from typing import Any, Dict, List

from ..core.orchestrator import BaseAgent, AgentTask, AgentResult
from ..providers.manager import AIMessage

logger = logging.getLogger(__name__)

SYSTEM = (
    "You are a software librarian. "
    "Categorize GitHub repositories into meaningful groups. "
    "Always respond with valid JSON only."
)

PROMPT = """\
Categorize these {total} GitHub repositories into meaningful groups.

Top languages: {languages}
Top topics: {topics}
Sample repos: {sample}

Create 8-15 meaningful categories. Return ONLY this JSON (no markdown):
{{
  "categories": {{
    "Category Name": {{
      "description": "What this category contains",
      "repos": ["owner/repo1", "owner/repo2"],
      "icon": "emoji"
    }}
  }},
  "stats": {{
    "total": {total},
    "languages": {languages_json},
    "top_10_starred": []
  }}
}}"""


class CategorizerAgent(BaseAgent):
    name = "categorizer"
    description = "Groups repos into semantic categories"

    # ─── Orchestrator Interface ───────────────────────────────────────────────

    async def run(self, task_or_repos, summaries=None) -> Any:
        """
        Dual interface:
          - run(AgentTask) → AgentResult  (Orchestrator)
          - run(repos: list, summaries: dict) → dict  (direct pipeline call)
        """
        if isinstance(task_or_repos, AgentTask):
            return await self._run_task(task_or_repos)
        # Direct call from pipeline
        return await self._categorize(task_or_repos, summaries or {})

    async def _run_task(self, task: AgentTask) -> AgentResult:
        repos = task.payload["repos"]
        summaries = task.payload.get("summaries", {})
        session_id = task.payload.get("session_id", "")
        task_id = "categorize_all"
        t0 = time.monotonic()

        if session_id and self.pm.is_task_completed(session_id, task_id):
            cached = self.pm.get_task_result(session_id, task_id)
            return AgentResult(task_id=task_id, agent_name=self.name, success=True, data=cached, duration_ms=0)

        if session_id:
            self.pm.start_task(session_id, task_id)

        try:
            result = await self._categorize(repos, summaries)
            if session_id:
                self.pm.complete_task(session_id, task_id, result=result)
            return AgentResult(task_id=task_id, agent_name=self.name, success=True, data=result, duration_ms=(time.monotonic() - t0) * 1000)
        except Exception as e:
            if session_id:
                self.pm.fail_task(session_id, task_id, str(e))
            return AgentResult(task_id=task_id, agent_name=self.name, success=False, error=str(e), duration_ms=(time.monotonic() - t0) * 1000)

    # ─── Core Logic ──────────────────────────────────────────────────────────

    async def _categorize(self, repos: List[Dict], summaries: Dict) -> Dict:
        languages = Counter(r.get("language", "Unknown") for r in repos if r.get("language"))
        topics = Counter(t for r in repos for t in (r.get("topics") or []))
        top_starred = sorted(repos, key=lambda r: r.get("stars", 0), reverse=True)[:10]
        sample = [r["full_name"] for r in top_starred[:20]]

        messages = [
            AIMessage(role="system", content=SYSTEM),
            AIMessage(
                role="user",
                content=PROMPT.format(
                    total=len(repos),
                    languages=", ".join(f"{k}({v})" for k, v in languages.most_common(8)),
                    topics=", ".join(f"{k}({v})" for k, v in topics.most_common(12)),
                    sample=", ".join(sample),
                    languages_json=json.dumps(dict(languages.most_common(10))),
                ),
            ),
        ]

        response = await self.ai.complete(messages, max_tokens=2048, temperature=0.3)
        content = response.content.strip()
        if content.startswith("```"):
            content = re.sub(r"^```[a-z]*\n?", "", content)
            content = re.sub(r"\n?```$", "", content.strip())

        parsed = json.loads(content)
        # Normalize: ensure "categories" key exists
        if "ai_categories" not in parsed and "categories" in parsed:
            parsed["ai_categories"] = parsed.pop("categories")

        # Enrich stats
        stats = parsed.setdefault("stats", {})
        stats["total"] = len(repos)
        stats["languages"] = dict(languages.most_common(15))
        stats["topics"] = dict(topics.most_common(20))
        stats["top_10_starred"] = [
            {"full_name": r["full_name"], "stars": r.get("stars", 0)}
            for r in top_starred
        ]
        return parsed
