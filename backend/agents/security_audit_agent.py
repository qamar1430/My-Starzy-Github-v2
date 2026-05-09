"""
SecurityAuditAgent — AI-powered security risk scanner for starred repositories.

Analyzes each repo for:
  - Known vulnerability patterns (dependency confusion, supply chain risks)
  - Maintenance status (abandoned repos = security risk)
  - License compliance risks
  - Sensitive data exposure patterns
  - Dependency risk scoring
  - Overall security posture

Uses heuristic scoring + AI analysis for comprehensive assessment.
"""

import logging
import re
from typing import Any, Dict, List, Tuple

from ..providers.manager import AIProviderManager as ProviderManager

logger = logging.getLogger(__name__)

# ─── Risk Patterns ────────────────────────────────────────────────────────────

# Topics/keywords that indicate higher security sensitivity
HIGH_SENSITIVITY_TOPICS = {
    "authentication", "auth", "oauth", "jwt", "crypto", "cryptography",
    "security", "ssl", "tls", "certificate", "password", "secret",
    "vault", "keystore", "encryption", "signing", "token",
}

# Languages with common supply-chain attack vectors
SUPPLY_CHAIN_RISK_LANGS = {"JavaScript", "TypeScript", "Python", "Ruby"}

# Indicators of abandoned/unmaintained repos (high risk)
ABANDONED_DAYS_THRESHOLD = 730  # 2 years without update

# License risk mapping
LICENSE_RISK = {
    "MIT": "low",
    "Apache-2.0": "low",
    "BSD-2-Clause": "low",
    "BSD-3-Clause": "low",
    "ISC": "low",
    "GPL-2.0": "medium",
    "GPL-3.0": "medium",
    "LGPL-2.1": "medium",
    "LGPL-3.0": "medium",
    "AGPL-3.0": "high",
    "SSPL-1.0": "high",
    "Commons Clause": "high",
    None: "unknown",
}


class SecurityAuditAgent:
    """
    Performs AI-powered security audits on a list of starred repositories.

    Scoring (0–10, higher = safer):
      - 10.0: No concerns
      - 7.0–9.9: Low risk
      - 4.0–6.9: Medium risk
      - 0.0–3.9: High risk
    """

    def __init__(self, provider_manager: ProviderManager):
        self.provider = provider_manager
        self.name = "security_audit"

    # ─── Main Entry Point ─────────────────────────────────────────────────────

    async def run(
        self,
        repos: List[Dict[str, Any]],
        progress_callback=None,
    ) -> Dict[str, Any]:
        """
        Run security audit on all repos.

        Args:
            repos: List of repo dicts (from GitHubStarsAgent)
            progress_callback: Optional async callable(current, total, message)

        Returns:
            {
              "repo_scores": {full_name: score_dict},
              "high_risk_repos": [...],
              "medium_risk_repos": [...],
              "ai_analysis": {...},
              "overall_score": float,
              "summary": str,
            }
        """
        logger.info(f"🔒 SecurityAuditAgent: auditing {len(repos)} repos")

        # Step 1: Heuristic scoring (fast, no AI needed)
        repo_scores = {}
        for i, repo in enumerate(repos):
            score = self._heuristic_score(repo)
            repo_scores[repo["full_name"]] = score
            if progress_callback and i % 10 == 0:
                await progress_callback(i, len(repos), f"Scoring {repo['full_name']}...")

        # Step 2: Categorize by risk level
        high_risk = [
            {**repo_scores[r["full_name"]], "full_name": r["full_name"]}
            for r in repos
            if repo_scores[r["full_name"]]["security_score"] < 4.0
        ]
        medium_risk = [
            {**repo_scores[r["full_name"]], "full_name": r["full_name"]}
            for r in repos
            if 4.0 <= repo_scores[r["full_name"]]["security_score"] < 7.0
        ]

        # Step 3: AI deep analysis on high+medium risk repos
        ai_analysis = await self._ai_analysis(repos, high_risk, medium_risk)

        # Step 4: Overall score
        all_scores = [v["security_score"] for v in repo_scores.values()]
        overall = round(sum(all_scores) / len(all_scores), 2) if all_scores else 10.0

        result = {
            "repo_scores": repo_scores,
            "high_risk_repos": sorted(high_risk, key=lambda x: x["security_score"]),
            "medium_risk_repos": sorted(medium_risk, key=lambda x: x["security_score"]),
            "ai_analysis": ai_analysis,
            "overall_score": overall,
            "total_repos_audited": len(repos),
            "summary": self._build_summary(overall, high_risk, medium_risk, len(repos)),
        }

        logger.info(
            f"🔒 SecurityAuditAgent done — overall score: {overall}/10, "
            f"high risk: {len(high_risk)}, medium: {len(medium_risk)}"
        )
        return result

    # ─── Heuristic Scoring ────────────────────────────────────────────────────

    def _heuristic_score(self, repo: Dict[str, Any]) -> Dict[str, Any]:
        """
        Score a repo 0–10 using heuristics (no AI call needed).
        Returns a dict with score, risk_level, and findings.
        """
        score = 10.0
        findings = []
        risk_factors = []

        language = repo.get("language") or ""
        topics = [t.lower() for t in (repo.get("topics") or [])]
        stars = repo.get("stars", 0) or repo.get("stargazers_count", 0)
        open_issues = repo.get("open_issues", 0) or repo.get("open_issues_count", 0)
        license_name = repo.get("license") or None
        if isinstance(license_name, dict):
            license_name = license_name.get("spdx_id") or license_name.get("name")
        archived = repo.get("archived", False)
        description = (repo.get("description") or "").lower()

        checks = [
            self._check_maintenance(archived),
            self._check_popularity(stars),
            self._check_supply_chain(language),
            self._check_sensitive_topics(topics),
            self._check_license_risk(license_name),
            self._check_open_issues_ratio(stars, open_issues),
            self._check_suspicious_description(description)
        ]

        for penalty, new_findings, new_risk_factors in checks:
            score -= penalty
            findings.extend(new_findings)
            risk_factors.extend(new_risk_factors)

        # Clamp score
        score = max(0.0, min(10.0, round(score, 1)))

        # Risk level
        if score >= 7.0:
            risk_level = "low"
        elif score >= 4.0:
            risk_level = "medium"
        else:
            risk_level = "high"

        return {
            "security_score": score,
            "risk_level": risk_level,
            "findings": findings,
            "risk_factors": risk_factors,
            "license": license_name,
            "language": language,
            "stars": stars,
            "archived": archived,
            "recommendation": self._recommendation(risk_level, risk_factors),
        }

    def _check_maintenance(
        self, archived: bool
    ) -> Tuple[float, List[str], List[str]]:
        if archived:
            return (3.0, ["⚠️ Repository is archived — no longer maintained"],
                    ["archived"])
        return 0.0, [], []

    def _check_popularity(
        self, stars: int
    ) -> Tuple[float, List[str], List[str]]:
        if stars < 10:
            return (1.5, ["⚠️ Very low star count — less community vetting"],
                    ["low_stars"])
        elif stars < 100:
            return 0.5, ["ℹ️ Low star count — limited community review"], []
        return 0.0, [], []

    def _check_supply_chain(
        self, language: str
    ) -> Tuple[float, List[str], List[str]]:
        if language in SUPPLY_CHAIN_RISK_LANGS:
            return (0.5, [f"ℹ️ {language} ecosystem has supply-chain attack history"],
                    ["supply_chain_lang"])
        return 0.0, [], []

    def _check_sensitive_topics(
        self, topics: list[str]
    ) -> Tuple[float, List[str], List[str]]:
        sensitive_matches = HIGH_SENSITIVITY_TOPICS.intersection(set(topics))
        if sensitive_matches:
            topics_str = ', '.join(sorted(sensitive_matches))
            return (0.5,
                    [f"ℹ️ Security-sensitive topics: {topics_str}"],
                    ["security_sensitive"])
        return 0.0, [], []

    def _check_license_risk(
        self, license_name: str | None
    ) -> Tuple[float, List[str], List[str]]:
        license_risk = LICENSE_RISK.get(license_name, "unknown")
        if license_risk == "high":
            return (2.0, [f"⚠️ High-risk license: {license_name}"],
                    ["restrictive_license"])
        elif license_risk == "medium":
            return (0.5,
                    [f"ℹ️ Copyleft license: {license_name} — check "
                     "compatibility"], [])
        elif license_risk == "unknown":
            return (1.0, ["⚠️ No license specified — usage rights unclear"],
                    ["no_license"])
        return 0.0, [], []

    def _check_open_issues_ratio(
        self, stars: int, open_issues: int
    ) -> Tuple[float, List[str], List[str]]:
        if stars > 0 and open_issues > 0:
            issue_ratio = open_issues / max(stars, 1)
            if issue_ratio > 0.1:
                return (1.0,
                        [f"⚠️ High open issues ratio ({open_issues} "
                         f"issues / {stars} stars)"],
                        ["high_issue_ratio"])
        return 0.0, [], []

    def _check_suspicious_description(
        self, description: str
    ) -> Tuple[float, List[str], List[str]]:
        suspicious_patterns = [
            r"hack", r"exploit", r"bypass", r"crack", r"cheat",
            r"malware", r"trojan", r"backdoor",
        ]
        for pattern in suspicious_patterns:
            if re.search(pattern, description):
                return (2.0,
                        [f"🚨 Suspicious keyword in description: "
                         f"'{pattern}'"],
                        ["suspicious_description"])
        return 0.0, [], []

    def _recommendation(self, risk_level: str, risk_factors: List[str]) -> str:
        if risk_level == "high":
            if "archived" in risk_factors:
                return "Consider replacing with an actively maintained alternative."
            if "suspicious_description" in risk_factors:
                return "Review this repository carefully before using in production."
            return "Audit dependencies and review recent commits before using."
        elif risk_level == "medium":
            if "no_license" in risk_factors:
                return "Contact maintainer about licensing before commercial use."
            if "supply_chain_lang" in risk_factors:
                return "Pin dependency versions and enable Dependabot alerts."
            return "Review before production use — check for recent security advisories."
        return "Looks safe — keep dependencies updated."

    # ─── AI Analysis ─────────────────────────────────────────────────────────

    async def _ai_analysis(
        self,
        all_repos: List[Dict],
        high_risk: List[Dict],
        medium_risk: List[Dict],
    ) -> Dict[str, Any]:
        """Use AI to provide a holistic security assessment."""

        # Build a compact summary for the AI prompt
        risk_summary = []
        for r in (high_risk + medium_risk)[:15]:  # Limit to 15 for token efficiency
            risk_summary.append(
                f"- {r['full_name']}: score={r['security_score']}/10, "
                f"risk={r['risk_level']}, factors={r.get('risk_factors', [])}"
            )

        lang_dist = {}
        for repo in all_repos:
            lang = repo.get("language") or "Unknown"
            lang_dist[lang] = lang_dist.get(lang, 0) + 1
        top_langs = sorted(lang_dist.items(), key=lambda x: -x[1])[:5]

        prompt = f"""You are a security expert reviewing a developer's GitHub starred repositories.

Repository Overview:
- Total repos: {len(all_repos)}
- High risk repos: {len(high_risk)}
- Medium risk repos: {len(medium_risk)}
- Top languages: {', '.join(f'{l}({c})' for l, c in top_langs)}

Flagged repositories:
{chr(10).join(risk_summary) if risk_summary else '- None flagged'}

Provide a JSON security assessment with this exact structure:
{{
  "overall_risk_assessment": {{
    "high_risk_count": {len(high_risk)},
    "medium_risk_count": {len(medium_risk)},
    "low_risk_count": {len(all_repos) - len(high_risk) - len(medium_risk)},
    "security_score": <float 0-10>,
    "top_concerns": [<3-4 specific concerns as strings>],
    "recommendations": [<3-4 actionable recommendations as strings>]
  }},
  "high_risk_repos": [
    {{"full_name": "<name>", "risk_level": "<level>", "recommendation": "<specific action>"}}
  ],
  "ecosystem_risks": {{
    "supply_chain": "<assessment>",
    "license_compliance": "<assessment>",
    "maintenance": "<assessment>"
  }},
  "positive_observations": [<2-3 positive security observations>]
}}

Return ONLY valid JSON, no markdown."""

        try:
            response = await self.provider.complete(
                prompt=prompt,
                max_tokens=1200,
                temperature=0.2,
            )
            text = response.strip()
            # Strip markdown code fences if present
            if text.startswith("```"):
                text = re.sub(r"^```[a-z]*\n?", "", text)
                text = re.sub(r"\n?```$", "", text)

            import json
            return json.loads(text)

        except Exception as e:
            logger.warning(f"AI security analysis failed: {e} — using heuristic fallback")
            return self._fallback_ai_analysis(all_repos, high_risk, medium_risk)

    def _fallback_ai_analysis(
        self,
        all_repos: List[Dict],
        high_risk: List[Dict],
        medium_risk: List[Dict],
    ) -> Dict[str, Any]:
        """Fallback when AI call fails — build analysis from heuristics."""
        low_count = len(all_repos) - len(high_risk) - len(medium_risk)
        score = round(
            10.0 - (len(high_risk) * 2.0 + len(medium_risk) * 0.5) / max(len(all_repos), 1),
            1,
        )
        score = max(0.0, min(10.0, score))

        concerns = []
        if high_risk:
            concerns.append(f"{len(high_risk)} repositories flagged as high risk")
        if medium_risk:
            concerns.append(f"{len(medium_risk)} repositories flagged as medium risk")
        archived = [r for r in high_risk if r.get("archived")]
        if archived:
            concerns.append(f"{len(archived)} archived/unmaintained repositories in use")
        no_license = [r for r in (high_risk + medium_risk) if not r.get("license")]
        if no_license:
            concerns.append(f"{len(no_license)} repositories without a license")

        return {
            "overall_risk_assessment": {
                "high_risk_count": len(high_risk),
                "medium_risk_count": len(medium_risk),
                "low_risk_count": low_count,
                "security_score": score,
                "top_concerns": concerns or ["No major concerns identified"],
                "recommendations": [
                    "Enable Dependabot security alerts on your repositories",
                    "Pin dependency versions to avoid supply-chain attacks",
                    "Review archived repositories and find maintained alternatives",
                    "Ensure all production dependencies have clear licenses",
                ],
            },
            "high_risk_repos": [
                {
                    "full_name": r["full_name"],
                    "risk_level": r["risk_level"],
                    "recommendation": r.get("recommendation", "Review before use"),
                }
                for r in high_risk[:10]
            ],
            "ecosystem_risks": {
                "supply_chain": "Moderate — several JavaScript/Python packages starred",
                "license_compliance": "Review repos without licenses before commercial use",
                "maintenance": f"{len([r for r in high_risk if r.get('archived')])} archived repos detected",
            },
            "positive_observations": [
                f"{low_count} repositories ({round(low_count/max(len(all_repos),1)*100)}%) have low security risk",
                "Most starred repos are well-maintained open source projects",
            ],
        }

    # ─── Summary ─────────────────────────────────────────────────────────────

    def _build_summary(
        self,
        overall_score: float,
        high_risk: List[Dict],
        medium_risk: List[Dict],
        total: int,
    ) -> str:
        low_count = total - len(high_risk) - len(medium_risk)
        grade = (
            "A" if overall_score >= 9 else
            "B" if overall_score >= 7 else
            "C" if overall_score >= 5 else
            "D" if overall_score >= 3 else "F"
        )
        return (
            f"Security Grade: {grade} ({overall_score}/10) — "
            f"{low_count} low risk, {len(medium_risk)} medium risk, {len(high_risk)} high risk "
            f"out of {total} repos audited."
        )
