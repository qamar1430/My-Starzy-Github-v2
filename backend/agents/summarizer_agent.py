"""Summarizer Agent — AI summary for each starred repo. Saves checkpoint per repo."""
from __future__ import annotations
import json
import logging
import time

from ..core.orchestrator import BaseAgent, AgentTask, AgentResult
from ..providers.manager import AIMessage

logger = logging.getLogger(__name__)

SYSTEM = "You are a concise technical writer. Summarize GitHub repos in 1-2 sentences. Always respond with valid JSON only."
PROMPT = """Summarize this GitHub repository:
Name: {name}
Description: {description}
Language: {language}
Topics: {topics}
Stars: {stars}

Return ONLY this JSON:
{{"summary": "1-2 sentence summary", "category": "AI/ML|Web Dev|DevOps|Security|Data|Mobile|Systems|Tools|Games|Other", "difficulty": "beginner|intermediate|advanced", "use_case": "What problem it solves", "tags": ["tag1","tag2","tag3"]}}"""


class SummarizerAgent(BaseAgent):
    name = "summarizer"
    description = "Generates AI summaries for each starred repo"

    async def run(self, task: AgentTask) -> AgentResult:
        repo = task.payload["repo"]
        session_id = task.payload["session_id"]
        task_id = task.task_id
        t0 = time.monotonic()

        if self.pm.is_task_done(session_id, task_id):
            cached = self.pm.get_task_result(session_id, task_id)
            return AgentResult(task_id=task_id, agent_name=self.name, success=True, data=cached, duration_ms=0)

        self.pm.start_task(session_id, task_id, "summarize")
        try:
            messages = [
                AIMessage(role="system", content=SYSTEM),
                AIMessage(role="user", content=PROMPT.format(name=repo["full_name"], description=repo.get("description", "No description"), language=repo.get("language", "Unknown"), topics=", ".join(repo.get("topics", [])), stars=repo.get("stars", 0))),
            ]
            response = await self.ai.complete(messages, max_tokens=256, temperature=0.3)
            content = response.content.strip()
            if content.startswith("```"):
                content = content.split("```")[1]
                if content.startswith("json"):
                    content = content[4:]
            result = json.loads(content)
            result["repo_id"] = repo["id"]
            result["full_name"] = repo["full_name"]
            result["ai_provider"] = response.provider
            self.pm.save_task_result(session_id, task_id, result, "summarize")
            return AgentResult(task_id=task_id, agent_name=self.name, success=True, data=result, duration_ms=(time.monotonic() - t0) * 1000)
        except Exception as e:
            fallback = {"repo_id": repo["id"], "full_name": repo["full_name"], "summary": repo.get("description", ""), "category": "Other", "difficulty": "intermediate", "use_case": "", "tags": [], "error": str(e)}
            self.pm.save_task_result(session_id, task_id, fallback, "summarize")
            return AgentResult(task_id=task_id, agent_name=self.name, success=True, data=fallback, duration_ms=(time.monotonic() - t0) * 1000)
