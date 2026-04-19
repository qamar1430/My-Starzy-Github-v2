"""Categorizer Agent — Groups repos into semantic categories using AI."""
from __future__ import annotations
import json
import logging
import time
from collections import Counter

from ..core.orchestrator import BaseAgent, AgentTask, AgentResult
from ..providers.manager import AIMessage

logger = logging.getLogger(__name__)

SYSTEM = "You are a software librarian. Categorize GitHub repositories into meaningful groups. Always respond with valid JSON only."
PROMPT = """Categorize these {total} GitHub repositories into meaningful groups.

Top languages: {languages}
Top topics: {topics}
Sample repos: {sample}

Create 8-15 meaningful categories. Return ONLY this JSON:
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

    async def run(self, task: AgentTask) -> AgentResult:
        repos = task.payload["repos"]
        session_id = task.payload["session_id"]
        task_id = "categorize_all"
        t0 = time.monotonic()

        if self.pm.is_task_done(session_id, task_id):
            cached = self.pm.get_task_result(session_id, task_id)
            return AgentResult(task_id=task_id, agent_name=self.name, success=True, data=cached, duration_ms=0)

        self.pm.start_task(session_id, task_id, "categorize")
        try:
            languages = Counter(r.get("language", "Unknown") for r in repos if r.get("language"))
            topics = Counter(t for r in repos for t in r.get("topics", []))
            top_starred = sorted(repos, key=lambda r: r.get("stars", 0), reverse=True)[:10]
            sample = [r["full_name"] for r in top_starred[:20]]

            messages = [
                AIMessage(role="system", content=SYSTEM),
                AIMessage(role="user", content=PROMPT.format(total=len(repos), languages=", ".join(f"{k}({v})" for k, v in languages.most_common(8)), topics=", ".join(f"{k}({v})" for k, v in topics.most_common(12)), sample=", ".join(sample), languages_json=json.dumps(dict(languages.most_common(10))))),
            ]
            response = await self.ai.complete(messages, max_tokens=2048, temperature=0.3)
            content = response.content.strip()
            if content.startswith("```"):
                content = content.split("```")[1]
                if content.startswith("json"):
                    content = content[4:]
            parsed = json.loads(content)
            parsed["stats"]["languages"] = dict(languages.most_common(15))
            parsed["stats"]["topics"] = dict(topics.most_common(20))
            parsed["stats"]["top_10_starred"] = [{"full_name": r["full_name"], "stars": r.get("stars", 0)} for r in top_starred]
            parsed["ai_categories"] = parsed.pop("categories", {})
            self.pm.save_task_result(session_id, task_id, parsed, "categorize")
            return AgentResult(task_id=task_id, agent_name=self.name, success=True, data=parsed, duration_ms=(time.monotonic() - t0) * 1000)
        except Exception as e:
            self.pm.fail_task(session_id, task_id, str(e))
            return AgentResult(task_id=task_id, agent_name=self.name, success=False, error=str(e), duration_ms=(time.monotonic() - t0) * 1000)
