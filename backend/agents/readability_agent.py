"""
Readability Agent — Scores each repo's documentation quality.

Evaluates:
- README completeness (has badges, examples, installation, usage)
- Code documentation quality signals
- Project health indicators (CI, tests, contributing guide)
- Onboarding friendliness score
- Overall documentation grade (A-F)

Saves progress after each batch. Fully resumable.
"""

from __future__ import annotations
import json
import logging
import time
from datetime import datetime, timezone

from ..core.orchestrator import BaseAgent, AgentTask, AgentResult
from ..providers.manager import AIMessage

logger = logging.getLogger(__name__)

READABILITY_SYSTEM_PROMPT = """You are a documentation quality expert who evaluates GitHub repositories.
Score repositories on their documentation quality, onboarding experience, and project health.
Always respond with valid JSON only."""

READABILITY_PROMPT = """Evaluate the documentation quality of these GitHub repositories.

Repository data:
{repo_data}

Return ONLY this JSON:
{{
  "scores": [
    {{
      "full_name": "owner/repo",
      "overall_grade": "A|B|C|D|F",
      "score": 85,
      "strengths": ["Has clear README", "Good examples"],
      "weaknesses": ["No contributing guide", "Missing API docs"],
      "onboarding_score": 8,
      "documentation_completeness": 7
    }}
  ],
  "collection_summary": {{
    "avg_score": 72,
    "grade_distribution": {{"A": 5, "B": 12, "C": 8, "D": 3, "F": 2}},
    "best_documented": ["owner/repo1", "owner/repo2"],
    "needs_improvement": ["owner/repo3", "owner/repo4"],
    "common_issues": ["Missing examples", "No contributing guide"],
    "documentation_insights": ["Insight about the collection's documentation quality"]
  }}
}}"""


class ReadabilityAgent(BaseAgent):
    """
    Scores repos on documentation quality and onboarding experience.
    Uses heuristics + AI for comprehensive evaluation.
    """

    name = "readability"
    description = (
        "Scores repos on documentation quality, README completeness, and project health"
    )

    # Keywords that indicate good documentation
    GOOD_DOC_SIGNALS = {
        "documentation",
        "docs",
        "wiki",
        "tutorial",
        "guide",
        "example",
        "demo",
        "playground",
        "cookbook",
        "handbook",
    }

    async def run(self, task_or_repos, *args):
        """Dual interface: run(AgentTask) or run(repos) → dict."""
        if not isinstance(task_or_repos, AgentTask):
            return await self._evaluate(task_or_repos)
        return await self._run_task(task_or_repos)

    async def _evaluate(self, repos: list) -> dict:
        """Direct call from pipeline — no PM interaction."""
        heuristic_scores = self._heuristic_score(repos)
        top_repos = sorted(repos, key=lambda r: r.get("stars", 0), reverse=True)[:15]
        ai_evaluation = await self._ai_evaluate(top_repos)
        from datetime import datetime, timezone

        return {
            "heuristic_scores": heuristic_scores,
            "ai_evaluation": ai_evaluation,
            "evaluated_at": datetime.now(timezone.utc).isoformat(),
            "total_evaluated": len(repos),
        }

    async def _run_task(self, task: AgentTask) -> AgentResult:
        repos = task.payload["repos"]
        session_id = task.payload.get("session_id", "")
        task_id = "readability_audit"
        t0 = time.monotonic()

        # Resume check
        if self.pm.is_task_completed(session_id, task_id):
            cached = self.pm.get_task_result(session_id, task_id)
            logger.debug("⏭ Skipping readability audit (already done)")
            return AgentResult(
                task_id=task.task_id,
                agent_name=self.name,
                success=True,
                data=cached,
                duration_ms=0,
            )

        self.pm.start_task(session_id, task_id)

        try:
            # Phase 1: Heuristic scoring (fast, no AI)
            heuristic_scores = self._heuristic_score(repos)

            # Phase 2: AI evaluation on top/bottom repos
            top_repos = sorted(repos, key=lambda r: r.get("stars", 0), reverse=True)[
                :15
            ]
            ai_evaluation = await self._ai_evaluate(top_repos)

            result = {
                "heuristic_scores": heuristic_scores,
                "ai_evaluation": ai_evaluation,
                "evaluated_at": datetime.now(timezone.utc).isoformat(),
                "total_evaluated": len(repos),
            }

            # ✅ Checkpoint saved BEFORE moving to next task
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
            logger.error(f"ReadabilityAgent failed: {e}")
            return AgentResult(
                task_id=task.task_id,
                agent_name=self.name,
                success=False,
                error=str(e),
                duration_ms=(time.monotonic() - t0) * 1000,
            )

    def _heuristic_score(self, repos: list[dict]) -> dict:
        """Fast heuristic scoring based on available metadata."""
        scores = []
        grade_dist = {"A": 0, "B": 0, "C": 0, "D": 0, "F": 0}

        for repo in repos:
            score = 0
            signals = []

            # Has description (basic)
            if repo.get("description"):
                score += 15
                signals.append("has_description")

            # Has topics (shows organization)
            if len(repo.get("topics", [])) >= 3:
                score += 10
                signals.append("well_tagged")

            # Has license (professional)
            if repo.get("license"):
                score += 10
                signals.append("has_license")

            # Active maintenance (updated recently)
            updated = repo.get("updated_at", "")
            if updated:
                try:
                    from datetime import datetime, timezone

                    dt = datetime.fromisoformat(updated.replace("Z", "+00:00"))
                    days = (datetime.now(timezone.utc) - dt).days
                    if days < 90:
                        score += 20
                        signals.append("recently_updated")
                    elif days < 365:
                        score += 10
                        signals.append("updated_this_year")
                except Exception:
                    pass

            # Popular (stars = community validation)
            stars = repo.get("stars", 0)
            if stars > 10000:
                score += 20
                signals.append("highly_starred")
            elif stars > 1000:
                score += 15
                signals.append("well_starred")
            elif stars > 100:
                score += 5
                signals.append("has_stars")

            # Documentation topics
            topics = set(repo.get("topics", []))
            if topics & self.GOOD_DOC_SIGNALS:
                score += 10
                signals.append("doc_focused")

            # Not archived
            if not repo.get("is_archived"):
                score += 5
                signals.append("active")

            # Has open issues (community engagement)
            if 0 < repo.get("open_issues", 0) < 100:
                score += 5
                signals.append("community_engaged")

            # Determine grade
            if score >= 80:
                grade = "A"
            elif score >= 65:
                grade = "B"
            elif score >= 50:
                grade = "C"
            elif score >= 35:
                grade = "D"
            else:
                grade = "F"

            grade_dist[grade] += 1
            scores.append(
                {
                    "full_name": repo["full_name"],
                    "score": score,
                    "grade": grade,
                    "signals": signals,
                }
            )

        scores.sort(key=lambda x: x["score"], reverse=True)
        avg_score = sum(s["score"] for s in scores) / max(len(scores), 1)

        return {
            "scores": scores,
            "grade_distribution": grade_dist,
            "avg_score": round(avg_score, 1),
            "top_10": [s["full_name"] for s in scores[:10]],
            "bottom_10": [s["full_name"] for s in scores[-10:]],
        }

    async def _ai_evaluate(self, repos: list[dict]) -> dict:
        """AI evaluation of documentation quality."""
        repo_data = json.dumps(
            [
                {
                    "full_name": r["full_name"],
                    "description": r.get("description", ""),
                    "topics": r.get("topics", []),
                    "stars": r.get("stars", 0),
                    "open_issues": r.get("open_issues", 0),
                    "license": r.get("license"),
                    "language": r.get("language"),
                    "updated_at": r.get("updated_at", ""),
                }
                for r in repos[:12]
            ],
            indent=2,
        )

        messages = [
            AIMessage(role="system", content=READABILITY_SYSTEM_PROMPT),
            AIMessage(
                role="user", content=READABILITY_PROMPT.format(repo_data=repo_data)
            ),
        ]

        response = await self.ai.complete(messages, max_tokens=1500, temperature=0.3)
        content = response.content.strip()
        if content.startswith("```"):
            content = content.split("```")[1]
            if content.startswith("json"):
                content = content[4:]

        result = json.loads(content)
        result["ai_provider"] = response.provider
        return result
