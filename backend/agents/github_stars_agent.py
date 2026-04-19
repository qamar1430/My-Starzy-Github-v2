"""
GitHub Stars Agent — Fetches all starred repos for a user with pagination.

Exposes both:
  - run(task: AgentTask) → AgentResult   (Orchestrator interface)
  - fetch_stars(username: str) → list    (direct call from pipeline)
"""
from __future__ import annotations
import asyncio
import logging
import time

import httpx

from ..core.orchestrator import BaseAgent, AgentTask, AgentResult
from ..core.progress_manager import ProgressManager
from ..providers.manager import AIProviderManager

logger = logging.getLogger(__name__)


class GitHubStarsAgent(BaseAgent):
    name = "github_stars"
    description = "Fetches all starred repos for a GitHub user"

    def __init__(
        self,
        ai_manager: AIProviderManager,
        progress_manager: ProgressManager,
        github_token: str = "",
    ):
        super().__init__(ai_manager, progress_manager)
        self.github_token = github_token

    # ─── Orchestrator Interface ───────────────────────────────────────────────

    async def run(self, task: AgentTask) -> AgentResult:
        """Called by Orchestrator.submit()."""
        username = task.payload["username"]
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
            repos = await self.fetch_stars(username)
            result = {"repos": repos, "username": username, "total": len(repos)}
            # ✅ Checkpoint saved BEFORE moving to next task
            if session_id:
                self.pm.complete_task(session_id, task_id, result=result)
            return AgentResult(
                task_id=task_id, agent_name=self.name,
                success=True, data=result,
                duration_ms=(time.monotonic() - t0) * 1000,
            )
        except Exception as e:
            if session_id:
                self.pm.fail_task(session_id, task_id, str(e))
            return AgentResult(
                task_id=task_id, agent_name=self.name,
                success=False, error=str(e),
                duration_ms=(time.monotonic() - t0) * 1000,
            )

    # ─── Direct Call Interface (used by pipeline) ─────────────────────────────

    async def fetch_stars(self, username: str) -> list[dict]:
        """
        Fetch all starred repos for a GitHub user.
        Returns a list of normalized repo dicts.
        """
        headers = {
            "Accept": "application/vnd.github.v3+json",
            "User-Agent": "My-Starzy-Github-/2.0",
        }
        if self.github_token:
            headers["Authorization"] = f"token {self.github_token}"

        repos: list[dict] = []
        page = 1

        async with httpx.AsyncClient(timeout=30) as client:
            while True:
                resp = await client.get(
                    f"https://api.github.com/users/{username}/starred",
                    headers=headers,
                    params={"per_page": 100, "page": page},
                )
                resp.raise_for_status()
                data = resp.json()

                if not data:
                    break

                for r in data:
                    repos.append({
                        "id": r["id"],
                        "full_name": r["full_name"],
                        "name": r["name"],
                        "owner": r["owner"]["login"],
                        "description": r.get("description", ""),
                        "url": r["html_url"],
                        "stars": r.get("stargazers_count", 0),
                        "forks": r.get("forks_count", 0),
                        "language": r.get("language"),
                        "topics": r.get("topics", []),
                        "created_at": r.get("created_at", ""),
                        "updated_at": r.get("updated_at", ""),
                        "archived": r.get("archived", False),
                        "is_fork": r.get("fork", False),
                        "license": (
                            r["license"].get("spdx_id") or r["license"].get("name")
                            if r.get("license") else None
                        ),
                        "open_issues": r.get("open_issues_count", 0),
                        "watchers": r.get("watchers_count", 0),
                        "size_kb": r.get("size", 0),
                        "default_branch": r.get("default_branch", "main"),
                    })

                if len(data) < 100:
                    break

                page += 1

                # Respect rate limit
                remaining = int(resp.headers.get("X-RateLimit-Remaining", 60))
                if remaining < 5:
                    logger.warning("GitHub rate limit low — sleeping 60s")
                    await asyncio.sleep(60)

        logger.info(f"Fetched {len(repos)} starred repos for @{username}")
        return repos
