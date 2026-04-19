"""
Security Audit Agent — Scans repos for security signals and risk indicators.

Analyzes each repo for:
- Known vulnerability patterns (dependency risks, CVE mentions)
- Security-related topics (auth, crypto, network, etc.)
- Maintenance health (last update, open issues, archived status)
- License compliance risks
- Supply chain risk indicators

Saves progress after each batch. Fully resumable.
"""
from __future__ import annotations
import json
import logging
import time
from collections import Counter
from datetime import datetime, timezone
from typing import Any

from ..core.orchestrator import BaseAgent, AgentTask, AgentResult
from ..providers.manager import AIMessage

logger = logging.getLogger(__name__)

SECURITY_SYSTEM_PROMPT = """You are a security expert analyzing GitHub repositories for risk signals.
Identify security concerns, vulnerability patterns, and risk indicators.
Always respond with valid JSON only."""

SECURITY_PROMPT = """Analyze these GitHub repositories for security risk signals.

Repository data:
{repo_data}

Return ONLY this JSON:
{{
  "high_risk_repos": [
    {{
      "full_name": "owner/repo",
      "risk_level": "high|medium|low",
      "risk_factors": ["factor 1", "factor 2"],
      "recommendation": "What to do about this"
    }}
  ],
  "security_patterns": {{
    "auth_related": ["repos dealing with auth/identity"],
    "crypto_related": ["repos dealing with cryptography"],
    "network_related": ["repos dealing with network/HTTP"],
    "dependency_heavy": ["repos with many dependencies = higher supply chain risk"]
  }},
  "overall_risk_assessment": {{
    "high_risk_count": 0,
    "medium_risk_count": 0,
    "low_risk_count": 0,
    "top_concerns": ["concern 1", "concern 2"],
    "security_score": 8,
    "recommendations": ["recommendation 1", "recommendation 2"]
  }}
}}"""


class SecurityAuditAgent(BaseAgent):
    """
    Scans starred repos for security signals and risk indicators.
    Uses both heuristic analysis and AI for comprehensive coverage.
    """

    name = "security_audit"
    description = "Scans repos for security risks, CVEs, and vulnerability patterns"

    # Topics that indicate security-sensitive repos
    SECURITY_TOPICS = {
        "authentication", "authorization", "oauth", "jwt", "crypto", "cryptography",
        "ssl", "tls", "security", "vulnerability", "cve", "exploit", "penetration-testing",
        "firewall", "encryption", "hashing", "password", "secrets", "vault",
    }

    # Topics that indicate high supply-chain risk
    HIGH_RISK_TOPICS = {
        "package-manager", "dependency", "npm", "pip", "cargo", "bundler",
        "build-tool", "ci-cd", "devops", "infrastructure",
    }

    async def run(self, task: AgentTask) -> AgentResult:
        repos = task.payload["repos"]
        session_id = task.payload["session_id"]
        task_id = "security_audit"
        t0 = time.monotonic()

        # Resume check
        if self.pm.is_task_done(session_id, task_id):
            cached = self.pm.get_task_result(session_id, task_id)
            logger.debug("⏭ Skipping security audit (already done)")
            return AgentResult(task_id=task.task_id, agent_name=self.name, success=True, data=cached, duration_ms=0)

        self.pm.start_task(session_id, task_id, "security_audit")

        try:
            # Phase 1: Heuristic analysis (no AI needed)
            heuristic = self._heuristic_scan(repos)

            # Phase 2: AI analysis on high-risk subset
            high_risk_repos = [r for r in repos if r["full_name"] in heuristic["flagged_repos"]][:20]
            ai_analysis = await self._ai_security_analysis(high_risk_repos or repos[:20])

            result = {
                **heuristic,
                "ai_analysis": ai_analysis,
                "scanned_at": datetime.now(timezone.utc).isoformat(),
                "total_scanned": len(repos),
            }

            # 💾 Save checkpoint
            self.pm.save_task_result(session_id, task_id, result, task_type="security_audit",
                                     duration_ms=(time.monotonic() - t0) * 1000)

            return AgentResult(task_id=task.task_id, agent_name=self.name, success=True, data=result,
                               duration_ms=(time.monotonic() - t0) * 1000)

        except Exception as e:
            self.pm.fail_task(session_id, task_id, str(e))
            logger.error(f"SecurityAudit failed: {e}")
            return AgentResult(task_id=task.task_id, agent_name=self.name, success=False, error=str(e),
                               duration_ms=(time.monotonic() - t0) * 1000)

    def _heuristic_scan(self, repos: list[dict]) -> dict:
        """Fast heuristic scan — no AI needed."""
        flagged = []
        security_repos = []
        unmaintained = []
        archived = []
        no_license = []

        now = datetime.now(timezone.utc)

        for repo in repos:
            topics = set(repo.get("topics", []))
            name = repo["full_name"]

            # Security-sensitive repos
            if topics & self.SECURITY_TOPICS:
                security_repos.append(name)

            # Archived repos
            if repo.get("is_archived"):
                archived.append(name)

            # No license (legal risk)
            if not repo.get("license"):
                no_license.append(name)

            # Unmaintained (no update in 2+ years)
            updated = repo.get("updated_at", "")
            if updated:
                try:
                    dt = datetime.fromisoformat(updated.replace("Z", "+00:00"))
                    days_since = (now - dt).days
                    if days_since > 730:
                        unmaintained.append({"full_name": name, "days_since_update": days_since})
                except Exception:
                    pass

            # Flag repos with security topics + high open issues
            if (topics & self.SECURITY_TOPICS) and repo.get("open_issues", 0) > 50:
                flagged.append(name)

        return {
            "flagged_repos": flagged,
            "security_sensitive_repos": security_repos[:30],
            "archived_repos": archived,
            "no_license_repos": no_license[:20],
            "unmaintained_repos": unmaintained[:20],
            "stats": {
                "total": len(repos),
                "security_sensitive": len(security_repos),
                "archived": len(archived),
                "no_license": len(no_license),
                "unmaintained": len(unmaintained),
                "flagged_high_risk": len(flagged),
            },
        }

    async def _ai_security_analysis(self, repos: list[dict]) -> dict:
        """AI-powered security analysis on a subset of repos."""
        repo_data = json.dumps([
            {
                "full_name": r["full_name"],
                "topics": r.get("topics", []),
                "open_issues": r.get("open_issues", 0),
                "is_archived": r.get("is_archived", False),
                "license": r.get("license"),
                "stars": r.get("stars", 0),
                "updated_at": r.get("updated_at", ""),
            }
            for r in repos[:15]
        ], indent=2)

        messages = [
            AIMessage(role="system", content=SECURITY_SYSTEM_PROMPT),
            AIMessage(role="user", content=SECURITY_PROMPT.format(repo_data=repo_data)),
        ]

        response = await self.ai.complete(messages, max_tokens=1500, temperature=0.2)
        content = response.content.strip()
        if content.startswith("```"):
            content = content.split("```")[1]
            if content.startswith("json"):
                content = content[4:]

        result = json.loads(content)
        result["ai_provider"] = response.provider
        return result
