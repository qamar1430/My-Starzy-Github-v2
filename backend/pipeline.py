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
- Progress events: SSE-compatible event stream for real-time UI updates
- Batch summarization: groups repos for efficient AI prompts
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

    def __init__(self, ai: AIProviderManager, pm: ProgressManager, github_token: str = ""):
        self.ai = ai
        self.pm = pm
        self.github_token = github_token

        # Initialize all 8 agents
        self.github_agent = GitHubStarsAgent(ai, pm, github_token=github_token)
        self.summarizer = SummarizerAgent(ai, pm)
        self.categorizer = CategorizerAgent(ai, pm)
        self.trend_analyst = TrendAnalystAgent(ai, pm)
        self.recommender = RecommenderAgent(ai, pm)
        self.security_auditor = SecurityAuditAgent(ai, pm)
        self.readability_scorer = ReadabilityAgent(ai, pm)
        self.readme_generator = ReadmeGeneratorAgent(ai, pm)

        self.orchestrator = Orchestrator([
            self.github_agent,
            self.summarizer,
            self.categorizer,
            self.trend_analyst,
            self.recommender,
            self.security_auditor,
            self.readability_scorer,
            self.readme_generator,
        ])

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
        # ── Session Setup ──────────────────────────────────────────────────
        if session_id is None and resume:
            session_id = self.pm.find_resumable_session(username)
            if session_id:
                yield self._event("resume", f"🔄 Resuming interrupted session for @{username}", {"session_id": session_id})

        if session_id is None:
            session_id = str(uuid.uuid4())
            self.pm.create_session(session_id, username)
            yield self._event("start", f"🚀 Starting analysis for @{username}", {"session_id": session_id})
        else:
            self.pm.update_session(session_id, status="running")
            yield self._event("resume", f"🔄 Resuming analysis for @{username}", {"session_id": session_id})

        t_pipeline_start = time.monotonic()

        try:
            # ── Stage 1: Fetch Stars ───────────────────────────────────────
            yield self._event("stage", "⭐ Fetching starred repositories...", {"stage": 1, "agent": "github_stars"})

            fetch_task = AgentTask(
                task_id="fetch_stars",
                agent_name="github_stars",
                payload={"username": username, "session_id": session_id},
            )
            fetch_result = await self.orchestrator.submit(fetch_task)

            if not fetch_result.success:
                raise RuntimeError(f"Failed to fetch stars: {fetch_result.error}")

            repos = fetch_result.data["repos"]
            total = len(repos)
            self.pm.update_session(session_id, total_repos=total, status="running")

            yield self._event("stage_done", f"✅ Fetched {total:,} starred repos", {
                "stage": 1, "total_repos": total, "agent": "github_stars",
                "duration_ms": fetch_result.duration_ms,
            })

            # ── Stage 2: Summarize (Parallel) ─────────────────────────────
            yield self._event("stage", f"📝 Summarizing {total:,} repos in parallel...", {"stage": 2, "agent": "summarizer"})

            # Determine concurrency based on available providers
            concurrency = self.ai.adaptive_concurrency
            yield self._event("info", f"🔧 Using {concurrency} parallel workers ({len([p for p in self.ai.providers if p.is_available()])} AI providers active)", {})

            summaries = await self._parallel_summarize(repos, session_id, concurrency, username)
            done_count = len(summaries)

            yield self._event("stage_done", f"✅ Summarized {done_count:,}/{total:,} repos", {
                "stage": 2, "summarized": done_count, "agent": "summarizer",
            })

            # ── Stage 3: Categorize ────────────────────────────────────────
            yield self._event("stage", "🗂️ Categorizing repositories...", {"stage": 3, "agent": "categorizer"})

            cat_task = AgentTask(
                task_id="categorize_all",
                agent_name="categorizer",
                payload={"repos": repos, "summaries": summaries, "session_id": session_id},
            )
            cat_result = await self.orchestrator.submit(cat_task)
            categories = cat_result.data.get("ai_categories", {}) if cat_result.success else {}

            yield self._event("stage_done", f"✅ Created {len(categories)} categories", {
                "stage": 3, "categories": len(categories), "agent": "categorizer",
                "duration_ms": cat_result.duration_ms,
            })

            # ── Stages 4-7: Run in parallel (independent of each other) ───
            yield self._event("stage", "🔬 Running parallel analysis (trends + recommendations + security + readability)...", {"stage": "4-7"})

            trend_task = AgentTask(
                task_id="analyze_trends",
                agent_name="trend_analyst",
                payload={"repos": repos, "session_id": session_id},
            )
            recommend_task = AgentTask(
                task_id="recommend_all",
                agent_name="recommender",
                payload={"repos": repos, "categories": categories, "session_id": session_id},
            )
            security_task = AgentTask(
                task_id="security_audit",
                agent_name="security_audit",
                payload={"repos": repos, "session_id": session_id},
            )
            readability_task = AgentTask(
                task_id="readability_audit",
                agent_name="readability",
                payload={"repos": repos, "session_id": session_id},
            )

            # Run all 4 analysis stages in parallel
            parallel_results = await asyncio.gather(
                self.orchestrator.submit(trend_task),
                self.orchestrator.submit(recommend_task),
                self.orchestrator.submit(security_task),
                self.orchestrator.submit(readability_task),
                return_exceptions=True,
            )

            trend_result, recommend_result, security_result, readability_result = parallel_results

            trends = trend_result.data if hasattr(trend_result, "data") and trend_result.success else {}
            recommendations = recommend_result.data if hasattr(recommend_result, "data") and recommend_result.success else {}
            security = security_result.data if hasattr(security_result, "data") and security_result.success else {}
            readability = readability_result.data if hasattr(readability_result, "data") and readability_result.success else {}

            yield self._event("stage_done", "✅ Parallel analysis complete (trends + recommendations + security + readability)", {
                "stage": "4-7",
                "trends_ok": bool(trends),
                "recommendations_ok": bool(recommendations),
                "security_ok": bool(security),
                "readability_ok": bool(readability),
            })

            # ── Stage 8: Generate README ───────────────────────────────────
            yield self._event("stage", "📄 Generating curated README...", {"stage": 8, "agent": "readme_generator"})

            readme_task = AgentTask(
                task_id="generate_readme",
                agent_name="readme_generator",
                payload={
                    "repos": repos,
                    "summaries": summaries,
                    "categories": categories,
                    "recommendations": recommendations,
                    "username": username,
                    "session_id": session_id,
                },
            )
            readme_result = await self.orchestrator.submit(readme_task)

            yield self._event("stage_done", "✅ README generated", {
                "stage": 8, "agent": "readme_generator",
                "duration_ms": readme_result.duration_ms if hasattr(readme_result, "duration_ms") else 0,
            })

            # ── Complete ───────────────────────────────────────────────────
            total_ms = (time.monotonic() - t_pipeline_start) * 1000
            self.pm.complete_session(session_id)

            yield self._event("complete", f"🎉 Analysis complete for @{username}!", {
                "session_id": session_id,
                "total_repos": total,
                "categories": len(categories),
                "duration_ms": total_ms,
                "providers_used": [p.name for p in self.ai.providers if p.is_available()],
            })

        except Exception as e:
            logger.error(f"Pipeline failed for @{username}: {e}", exc_info=True)
            self.pm.fail_session(session_id, str(e))
            yield self._event("error", f"❌ Pipeline failed: {e}", {"session_id": session_id, "error": str(e)})
            raise

    async def _parallel_summarize(
        self,
        repos: list[dict],
        session_id: str,
        concurrency: int,
        username: str,
    ) -> dict:
        """
        Summarize repos in parallel with adaptive concurrency.
        Skips already-summarized repos (resume support).
        """
        # Find which repos still need summarization
        all_task_ids = [f"summarize_{r['id']}" for r in repos]
        pending_ids = self.pm.get_pending_tasks(session_id, all_task_ids)
        pending_repos = [r for r in repos if f"summarize_{r['id']}" in pending_ids]

        if not pending_repos:
            logger.info("⏭ All repos already summarized (resuming from checkpoint)")
            return self.pm.get_all_results(session_id, "summarize")

        logger.info(f"📝 Summarizing {len(pending_repos)}/{len(repos)} repos (concurrency={concurrency})")

        semaphore = asyncio.Semaphore(concurrency)
        processed = 0

        async def summarize_one(repo: dict) -> None:
            nonlocal processed
            async with semaphore:
                task = AgentTask(
                    task_id=f"summarize_{repo['id']}",
                    agent_name="summarizer",
                    payload={"repo": repo, "session_id": session_id},
                )
                await self.orchestrator.submit(task)
                processed += 1
                # Update session progress
                self.pm.update_session(session_id, processed_repos=processed)

        await asyncio.gather(*[summarize_one(r) for r in pending_repos])

        return self.pm.get_all_results(session_id, "summarize")

    @staticmethod
    def _event(event_type: str, message: str, data: dict) -> dict:
        """Create a standardized progress event."""
        return {
            "type": event_type,
            "message": message,
            "data": data,
            "timestamp": time.time(),
        }
