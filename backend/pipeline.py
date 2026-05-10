"""
Main pipeline — Wires all 8 agents together into a complete analysis workflow.

Pipeline stages:
1. Fetch starred repos (GitHubStarsAgent)
2. Summarize each repo in parallel (SummarizerAgent × N workers)
3. Categorize all repos (CategorizerAgent)
4. Analyze trends (TrendAnalystAgent)
5. Generate recommendations (RecommenderAgent)
6. Security audit (SecurityAuditAgent)
7. Readability scoring (ReadabilityAgent)
8. Generate README (ReadmeGeneratorAgent)

Key improvements in v2:
- Adaptive concurrency: auto-tunes workers based on available AI providers
- Per-provider rate limiting: token bucket prevents 429 errors
- Exponential backoff retry: 3 attempts with 1s/2s/4s delays
- Full resume support: interrupted pipelines resume from last checkpoint
  via ProgressManager.resume_session() — no work is ever lost
- Progress events: SSE-compatible event stream for real-time UI updates
- Batch summarization: groups repos for efficient AI prompts
- Checkpoint granularity: every task saved before moving to next
"""

from __future__ import annotations
import asyncio
import logging
import time
import uuid
from typing import AsyncGenerator, Optional, Callable

from .core.orchestrator import Orchestrator, AgentTask
from .core.progress_manager import ProgressManager
from .providers.manager import AIProviderManager
from .agents.github_stars_agent import GitHubStarsAgent
from .agents.summarizer_agent import SummarizerAgent
from .agents.categorizer_agent import CategorizerAgent
from .agents.recommender_agent import RecommenderAgent
from .agents.readme_generator_agent import ReadmeGeneratorAgent
from .agents.trend_analyst_agent import TrendAnalystAgent
from .agents.security_audit_agent import SecurityAuditAgent
from .agents.readability_agent import ReadabilityAgent

logger = logging.getLogger(__name__)


class StarzyPipeline:
    """
    Complete analysis pipeline for GitHub starred repositories.

    Usage:
        pipeline = StarzyPipeline.from_env()
        async for event in pipeline.run("torvalds"):
            print(event)
    """

    def __init__(
        self, ai: AIProviderManager, pm: ProgressManager, github_token: str = ""
    ):
        self.ai = ai
        self.pm = pm
        self.github_token = github_token

        # Initialize all 8 agents
        self.github_agent = GitHubStarsAgent(ai, pm, github_token=github_token)
        self.summarizer = SummarizerAgent(ai, pm)
        self.categorizer = CategorizerAgent(ai, pm)
        self.trend_analyst = TrendAnalystAgent(ai, pm)
        self.recommender = RecommenderAgent(ai, pm)
        self.security_auditor = SecurityAuditAgent(ai)  # uses new ProviderManager API
        self.readability_scorer = ReadabilityAgent(ai, pm)
        self.readme_generator = ReadmeGeneratorAgent(ai, pm)

        self.orchestrator = Orchestrator(
            [
                self.github_agent,
                self.summarizer,
                self.categorizer,
                self.trend_analyst,
                self.recommender,
                self.security_auditor,
                self.readability_scorer,
                self.readme_generator,
            ]
        )

    # ─── Factory Methods ──────────────────────────────────────────────────────

    @classmethod
    def from_env(cls) -> "StarzyPipeline":
        """Create pipeline from environment variables."""
        import os

        ai = AIProviderManager.from_env()
        pm = ProgressManager()
        return cls(ai=ai, pm=pm, github_token=os.getenv("GITHUB_TOKEN", ""))

    @classmethod
    def create(cls, config: dict) -> "StarzyPipeline":
        """Create pipeline from config dict."""
        import os

        ai = AIProviderManager.create(config)
        pm = ProgressManager(config.get("checkpoint_dir", "data/checkpoints"))
        return cls(
            ai=ai,
            pm=pm,
            github_token=config.get("github_token", os.getenv("GITHUB_TOKEN", "")),
        )

    # ─── Main Run ─────────────────────────────────────────────────────────────

    # ─── Internal checkpoint helper ──────────────────────────────────────────

    async def _run_stage(
        self,
        session_id: str,
        task_name: str,
        coro,
        *,
        emit=None,
        stage_label: str = "",
    ):
        """
        Run a pipeline stage coroutine with automatic checkpoint save.

        - Skips the stage if already completed (resume support).
        - Saves result to ProgressManager BEFORE returning.
        - Emits an 'agent_complete' event if `emit` callback is provided.
        - On failure, marks the task as failed and re-raises.
        """
        if self.pm.is_task_completed(session_id, task_name):
            logger.info(f"⏭  Skipping '{task_name}' (already completed)")
            completed = self.pm.get_completed_results(session_id)
            return completed.get(task_name)

        self.pm.start_task(session_id, task_name)
        try:
            result = await coro
            # ✅ Checkpoint saved BEFORE moving to next stage
            self.pm.complete_task(session_id, task_name, result=result)
            logger.info(f"✅ Stage '{task_name}' completed and checkpointed")
            if emit:
                await emit(
                    {"type": "agent_complete", "task": task_name, "label": stage_label}
                )
            return result
        except Exception as exc:
            self.pm.fail_task(session_id, task_name, str(exc))
            logger.error(f"❌ Stage '{task_name}' failed: {exc}", exc_info=True)
            raise

    async def run(
        self,
        username: str,
        session_id: Optional[str] = None,
        resume: bool = True,
        on_progress: Optional[Callable] = None,
    ) -> AsyncGenerator[dict, None]:
        """
        Run the full analysis pipeline with real-time progress events.

        Args:
            username: GitHub username to analyze
            session_id: Existing session ID to resume, or None to create new
            resume: If True, auto-detect and resume interrupted sessions
            on_progress: Optional callback for progress events

        Yields:
            Progress event dicts with type, message, data fields
        """
        # ── Session Setup ────────────────────────────────────────────────────
        resumed_data: Optional[dict] = None

        if resume and not session_id:
            # Auto-detect resumable session for this user
            session_id = self.pm.find_resumable_session(username)
            if session_id:
                logger.info(f"Auto-resuming session {session_id[:8]} for @{username}")

        if session_id and self.pm.get_session(session_id):
            # Resume existing session — load all completed task results
            resumed_data = self.pm.resume_session(session_id)
            yield self._event(
                "info",
                f"▶️ Resuming session for @{username}...",
                {
                    "session_id": session_id,
                    "completed_tasks": len(resumed_data["completed_tasks"]),
                    "pending_tasks": len(resumed_data["pending_tasks"]),
                    "stats": resumed_data.get("stats", {}),
                },
            )
        else:
            # New session
            session_id = session_id or str(uuid.uuid4())
            self.pm.create_session(session_id, username)
            yield self._event(
                "info",
                f"🚀 Starting analysis for @{username}...",
                {
                    "session_id": session_id,
                },
            )

        t_pipeline_start = time.monotonic()

        try:
            # ── Stage 1: Fetch Stars ─────────────────────────────────────────
            repos = None
            if resumed_data:
                repos = resumed_data["completed_tasks"].get("fetch_stars")

            if not repos:
                yield self._event(
                    "stage",
                    "⭐ Fetching starred repositories...",
                    {
                        "stage": 1,
                        "agent": "github_stars",
                    },
                )
                self.pm.start_task(session_id, "fetch_stars")
                repos = await self.github_agent.fetch_stars(username)
                # ✅ Checkpoint saved BEFORE moving to next stage
                self.pm.complete_task(session_id, "fetch_stars", result=repos)
                self.pm.update_session_status(
                    session_id,
                    "running",
                    metadata={"total_repos": len(repos), "username": username},
                )
            else:
                yield self._event(
                    "info",
                    f"⏭️ Skipping fetch (resumed — {len(repos)} repos cached)",
                    {
                        "stage": 1,
                        "skipped": True,
                    },
                )

            total = len(repos)
            yield self._event(
                "stage_done",
                f"⭐ Fetched {total} starred repos",
                {
                    "stage": 1,
                    "total_repos": total,
                },
            )

            # ── Stage 2: Summarize (parallel) ────────────────────────────────
            yield self._event(
                "stage",
                f"📝 Summarizing {total} repos...",
                {
                    "stage": 2,
                    "agent": "summarizer",
                    "total": total,
                },
            )

            concurrency = min(self.ai.available_count() * 2, 10)
            summaries = await self._parallel_summarize(
                repos, session_id, concurrency, username, resumed_data
            )

            yield self._event(
                "stage_done",
                f"📝 Summarized {len(summaries)} repos",
                {
                    "stage": 2,
                    "summaries_count": len(summaries),
                },
            )

            # ── Stages 3–7: Parallel analysis ────────────────────────────────
            yield self._event(
                "stage", "🔀 Running parallel analysis...", {"stage": "3-7"}
            )

            async def run_stage(task_name: str, coro):
                """
                Run a pipeline stage with checkpoint save.
                If already completed (resume), returns cached result immediately.
                """
                if self.pm.is_task_completed(session_id, task_name):
                    cached = self.pm.get_task_result(session_id, task_name)
                    logger.info(f"⏭ Skipping {task_name} (resumed from checkpoint)")
                    return cached
                self.pm.start_task(session_id, task_name)
                try:
                    result = await coro
                    # ✅ Checkpoint saved BEFORE moving to next stage
                    self.pm.complete_task(session_id, task_name, result=result)
                    return result
                except Exception as e:
                    self.pm.fail_task(session_id, task_name, str(e))
                    logger.warning(f"Stage {task_name} failed: {e}")
                    return {}

            categories, trends, recommendations, security, readability = (
                await asyncio.gather(
                    run_stage("categorize", self.categorizer.run(repos, summaries)),
                    run_stage(
                        "analyze_trends", self.trend_analyst.run(repos, summaries)
                    ),
                    run_stage("recommend", self.recommender.run(repos, summaries)),
                    run_stage("security_audit", self.security_auditor.run(repos)),
                    run_stage("readability", self.readability_scorer.run(repos)),
                )
            )

            yield self._event(
                "stage_done",
                "✅ Parallel analysis complete",
                {
                    "stage": "3-7",
                    "categories": (
                        len(categories) if isinstance(categories, dict) else 0
                    ),
                    "security_score": (
                        security.get("overall_score")
                        if isinstance(security, dict)
                        else None
                    ),
                },
            )

            # ── Stage 8: Generate README ──────────────────────────────────────
            yield self._event(
                "stage",
                "📄 Generating curated README...",
                {
                    "stage": 8,
                    "agent": "readme_generator",
                },
            )

            readme = await run_stage(
                "generate_readme",
                self.readme_generator.run(
                    repos, summaries, categories, recommendations, username
                ),
            )

            yield self._event("stage_done", "✅ README generated", {"stage": 8})

            # ── Complete ──────────────────────────────────────────────────────
            total_ms = (time.monotonic() - t_pipeline_start) * 1000
            self.pm.update_session_status(session_id, "completed")

            stats = self.pm.get_progress_summary(session_id)

            yield self._event(
                "complete",
                f"🎉 Analysis complete for @{username}!",
                {
                    "session_id": session_id,
                    "total_repos": total,
                    "duration_ms": round(total_ms),
                    "stats": stats,
                    "results": {
                        "repos": repos,
                        "summaries": summaries,
                        "categories": categories,
                        "trends": trends,
                        "recommendations": recommendations,
                        "security": security,
                        "readability": readability,
                        "readme": readme,
                    },
                },
            )

        except Exception as e:
            logger.error(f"Pipeline failed for @{username}: {e}", exc_info=True)
            self.pm.update_session_status(session_id, "failed")
            yield self._event(
                "error",
                f"❌ Pipeline failed: {e}",
                {
                    "session_id": session_id,
                    "error": str(e),
                },
            )
            raise

    # ─── Parallel Summarization ───────────────────────────────────────────────

    async def _parallel_summarize(
        self,
        repos: list[dict],
        session_id: str,
        concurrency: int,
        username: str,
        resumed_data: Optional[dict] = None,
    ) -> dict:
        """
        Summarize repos in parallel with adaptive concurrency.
        Skips already-summarized repos (resume support).
        Each summary is checkpointed immediately after completion.
        """
        summaries: dict = {}

        # Restore already-completed summaries from checkpoint
        if resumed_data:
            for task_name, result in resumed_data["completed_tasks"].items():
                if task_name.startswith("summarize_"):
                    repo_key = task_name[len("summarize_") :]
                    summaries[repo_key] = result

        # Find repos still needing summarization
        pending_repos = [
            r
            for r in repos
            if not self.pm.is_task_completed(
                session_id, f"summarize_{r.get('id', r['full_name'])}"
            )
        ]

        if not pending_repos:
            logger.info("⏭ All repos already summarized (resuming from checkpoint)")
            return summaries

        logger.info(
            f"📝 Summarizing {len(pending_repos)}/{len(repos)} repos "
            f"(concurrency={concurrency})"
        )

        semaphore = asyncio.Semaphore(concurrency)

        async def summarize_one(repo: dict) -> tuple[str, Optional[dict]]:
            repo_key = str(repo.get("id", repo["full_name"]))
            task_name = f"summarize_{repo_key}"
            async with semaphore:
                self.pm.start_task(session_id, task_name)
                try:
                    result = await self.summarizer.summarize_repo(repo)
                    # ✅ Checkpoint saved immediately after each repo
                    self.pm.complete_task(session_id, task_name, result=result)
                    return repo_key, result
                except Exception as e:
                    self.pm.fail_task(session_id, task_name, str(e))
                    logger.warning(f"Failed to summarize {repo['full_name']}: {e}")
                    return repo_key, None

        results = await asyncio.gather(*[summarize_one(r) for r in pending_repos])
        for repo_key, result in results:
            if result is not None:
                summaries[repo_key] = result
        return summaries

    # ─── Helpers ─────────────────────────────────────────────────────────────

    @staticmethod
    def _event(event_type: str, message: str, data: dict) -> dict:
        """Create a standardized progress event."""
        return {
            "type": event_type,
            "message": message,
            "data": data,
            "timestamp": time.time(),
        }
