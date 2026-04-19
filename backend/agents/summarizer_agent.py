"""
Summarizer Agent — AI summary for each starred repo.

Saves a checkpoint per repo BEFORE moving to the next one.
Exposes both:
  - run(task: AgentTask) → AgentResult   (Orchestrator interface)
  - summarize_repo(repo: dict) → dict    (direct call from pipeline)
"""
from __future__ import annotations
import json
import logging
import re
import time

from ..core.orchestrator import BaseAgent, AgentTask, AgentResult
from ..providers.manager import AIMessage

logger = logging.getLogger(__name__)

SYSTEM = (
    "You are a concise technical writer. "
    "Summarize GitHub repos in 1-2 sentences. "
    "Always respond with valid JSON only."
)

PROMPT = """\
Summarize this GitHub repository:
Name: {name}
Description: {description}
Language: {language}
Topics: {topics}
Stars: {stars}

Return ONLY this JSON (no markdown, no explanation):
{{"summary": "1-2 sentence summary", "category": "AI/ML|Web Dev|DevOps|Security|Data|Mobile|Systems|Tools|Games|Other", "difficulty": "beginner|intermediate|advanced", "use_case": "What problem it solves", "tags": ["tag1","tag2","tag3"]}}"""


class SummarizerAgent(BaseAgent):
    name = "summarizer"
    description = "Generates AI summaries for each starred repo"

    # ─── Orchestrator Interface ───────────────────────────────────────────────

    async def run(self, task: AgentTask) -> AgentResult:
        """Called by Orchestrator.submit()."""
        repo = task.payload["repo"]
        session_id = task.payload.get("session_id", "")
        task_id = task.task_id
        t0 = time.monotonic()

        # Resume: return cached result if already done
        if session_id and self.pm.is_task_completed(session_id, task_id):
            cached = self.pm.get_task_result(session_id, task_id)
            return AgentResult(
                task_id=task_id, agent_name=self.name,
                success=True, data=cached, duration_ms=0,
            )

        if session_id:
            self.pm.start_task(session_id, task_id)

        try:
            result = await self.summarize_repo(repo)
            # ✅ Checkpoint saved BEFORE moving to next task
            if session_id:
                self.pm.complete_task(session_id, task_id, result=result)
            return AgentResult(
                task_id=task_id, agent_name=self.name,
                success=True, data=result,
                duration_ms=(time.monotonic() - t0) * 1000,
            )
        except Exception as e:
            fallback = self._fallback(repo, str(e))
            if session_id:
                self.pm.complete_task(session_id, task_id, result=fallback)
            return AgentResult(
                task_id=task_id, agent_name=self.name,
                success=True, data=fallback,
                duration_ms=(time.monotonic() - t0) * 1000,
            )

    # ─── Direct Call Interface (used by pipeline._parallel_summarize) ─────────

    async def summarize_repo(self, repo: dict) -> dict:
        """
        Summarize a single repo. Returns a dict with summary, category, etc.
        Does NOT interact with ProgressManager — caller handles checkpointing.
        """
        messages = [
            AIMessage(role="system", content=SYSTEM),
            AIMessage(
                role="user",
                content=PROMPT.format(
                    name=repo.get("full_name", repo.get("name", "unknown")),
                    description=repo.get("description") or "No description",
                    language=repo.get("language") or "Unknown",
                    topics=", ".join(repo.get("topics") or []) or "none",
                    stars=repo.get("stars", 0) or repo.get("stargazers_count", 0),
                ),
            ),
        ]

        response = await self.ai.complete(messages, max_tokens=256, temperature=0.3)
        content = response.content.strip()

        # Strip markdown code fences if present
        if content.startswith("```"):
            content = re.sub(r"^```[a-z]*\n?", "", content)
            content = re.sub(r"\n?```$", "", content.strip())

        result = json.loads(content)
        result["repo_id"] = repo.get("id", repo.get("full_name", ""))
        result["full_name"] = repo.get("full_name", "")
        result["ai_provider"] = response.provider
        return result

    # ─── Fallback ─────────────────────────────────────────────────────────────

    @staticmethod
    def _fallback(repo: dict, error: str) -> dict:
        return {
            "repo_id": repo.get("id", repo.get("full_name", "")),
            "full_name": repo.get("full_name", ""),
            "summary": repo.get("description") or "",
            "category": "Other",
            "difficulty": "intermediate",
            "use_case": "",
            "tags": [],
            "error": error,
        }
