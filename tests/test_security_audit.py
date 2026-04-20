"""
Tests for SecurityAuditAgent — heuristic scoring and risk categorization.
No AI calls needed (uses mocked provider).
"""
import pytest
import asyncio
import sys
import os
from unittest.mock import AsyncMock, MagicMock

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from backend.agents.security_audit_agent import SecurityAuditAgent
from backend.providers.base import AIResponse


# ─── Fixtures ─────────────────────────────────────────────────────────────────

def make_mock_provider(response_text='{"overall_risk_assessment": {"high_risk_count": 0, "medium_risk_count": 0, "low_risk_count": 1, "security_score": 9.0, "top_concerns": [], "recommendations": []}, "high_risk_repos": [], "ecosystem_risks": {"supply_chain": "low", "license_compliance": "ok", "maintenance": "ok"}, "positive_observations": ["All good"]}'):
    provider = MagicMock()
    provider.complete = AsyncMock(return_value=AIResponse(
        content=response_text,
        provider="mock",
        model="mock-model",
    ))
    return provider


def make_repo(**kwargs):
    defaults = {
        "full_name": "user/repo",
        "name": "repo",
        "description": "A test repository",
        "language": "Python",
        "stars": 500,
        "stargazers_count": 500,
        "forks": 50,
        "forks_count": 50,
        "open_issues": 10,
        "open_issues_count": 10,
        "topics": [],
        "license": "MIT",
        "archived": False,
    }
    defaults.update(kwargs)
    return defaults


# ─── Heuristic Scoring ────────────────────────────────────────────────────────

def test_healthy_repo_high_score():
    agent = SecurityAuditAgent(make_mock_provider())
    repo = make_repo(stars=1000, language="Go", license="MIT", archived=False)
    result = agent._heuristic_score(repo)
    assert result["security_score"] >= 7.0
    assert result["risk_level"] == "low"


def test_archived_repo_penalized():
    agent = SecurityAuditAgent(make_mock_provider())
    repo = make_repo(archived=True, stars=100)
    result = agent._heuristic_score(repo)
    assert result["security_score"] < 7.0
    assert "archived" in result["risk_factors"]
    assert any("archived" in f.lower() for f in result["findings"])


def test_no_license_penalized():
    agent = SecurityAuditAgent(make_mock_provider())
    repo = make_repo(license=None, stars=200)
    result = agent._heuristic_score(repo)
    assert "no_license" in result["risk_factors"]
    assert result["security_score"] < 9.0


def test_agpl_license_high_risk():
    agent = SecurityAuditAgent(make_mock_provider())
    repo = make_repo(license="AGPL-3.0", stars=500)
    result = agent._heuristic_score(repo)
    assert "restrictive_license" in result["risk_factors"]
    assert result["security_score"] < 8.0


def test_very_low_stars_penalized():
    agent = SecurityAuditAgent(make_mock_provider())
    repo = make_repo(stars=3)
    result = agent._heuristic_score(repo)
    assert "low_stars" in result["risk_factors"]


def test_supply_chain_lang_flagged():
    agent = SecurityAuditAgent(make_mock_provider())
    repo = make_repo(language="JavaScript", stars=500)
    result = agent._heuristic_score(repo)
    assert "supply_chain_lang" in result["risk_factors"]


def test_security_sensitive_topics():
    agent = SecurityAuditAgent(make_mock_provider())
    repo = make_repo(topics=["authentication", "jwt", "oauth"])
    result = agent._heuristic_score(repo)
    assert "security_sensitive" in result["risk_factors"]


def test_suspicious_description():
    agent = SecurityAuditAgent(make_mock_provider())
    repo = make_repo(description="A tool to hack and exploit systems")
    result = agent._heuristic_score(repo)
    assert "suspicious_description" in result["risk_factors"]
    # Penalty is -2.0, so score drops from 10 to ~8 for an otherwise healthy repo
    assert result["security_score"] < 9.0


def test_score_clamped_to_zero():
    """Score should never go below 0."""
    agent = SecurityAuditAgent(make_mock_provider())
    repo = make_repo(
        archived=True,
        stars=1,
        license="AGPL-3.0",
        description="hack exploit backdoor",
        open_issues=1000,
    )
    result = agent._heuristic_score(repo)
    assert result["security_score"] >= 0.0


def test_score_clamped_to_ten():
    """Score should never exceed 10."""
    agent = SecurityAuditAgent(make_mock_provider())
    repo = make_repo(stars=50000, language="Rust", license="MIT", archived=False)
    result = agent._heuristic_score(repo)
    assert result["security_score"] <= 10.0


def test_high_issue_ratio_penalized():
    agent = SecurityAuditAgent(make_mock_provider())
    repo = make_repo(stars=100, open_issues=50)  # 50% ratio
    result = agent._heuristic_score(repo)
    assert "high_issue_ratio" in result["risk_factors"]


def test_risk_level_categories():
    agent = SecurityAuditAgent(make_mock_provider())

    # Low risk
    r = agent._heuristic_score(make_repo(stars=1000, license="MIT"))
    assert r["risk_level"] == "low"

    # High risk (archived + no license + low stars)
    r = agent._heuristic_score(make_repo(archived=True, stars=2, license=None))
    assert r["risk_level"] in ("high", "medium")


def test_recommendation_present():
    agent = SecurityAuditAgent(make_mock_provider())
    result = agent._heuristic_score(make_repo())
    assert "recommendation" in result
    assert len(result["recommendation"]) > 0


# ─── Full Run ─────────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_run_empty_repos():
    agent = SecurityAuditAgent(make_mock_provider())
    result = await agent.run([])
    assert result["total_repos_audited"] == 0
    assert result["overall_score"] == 10.0
    assert result["high_risk_repos"] == []
    assert result["medium_risk_repos"] == []


@pytest.mark.asyncio
async def test_run_single_healthy_repo():
    agent = SecurityAuditAgent(make_mock_provider())
    repos = [make_repo(full_name="user/healthy", stars=1000, license="MIT")]
    result = await agent.run(repos)
    assert result["total_repos_audited"] == 1
    assert result["overall_score"] > 0


@pytest.mark.asyncio
async def test_run_mixed_repos():
    agent = SecurityAuditAgent(make_mock_provider())
    repos = [
        make_repo(full_name="user/good", stars=1000, license="MIT"),
        make_repo(full_name="user/bad", stars=2, archived=True, license=None),
        make_repo(full_name="user/medium", stars=50, language="JavaScript"),
    ]
    result = await agent.run(repos)
    assert result["total_repos_audited"] == 3
    assert "repo_scores" in result
    assert "user/good" in result["repo_scores"]
    assert "user/bad" in result["repo_scores"]


@pytest.mark.asyncio
async def test_run_progress_callback():
    agent = SecurityAuditAgent(make_mock_provider())
    calls = []

    async def cb(current, total, msg):
        calls.append((current, total, msg))

    repos = [make_repo(full_name=f"user/repo-{i}") for i in range(15)]
    await agent.run(repos, progress_callback=cb)
    assert len(calls) > 0


@pytest.mark.asyncio
async def test_run_summary_string():
    agent = SecurityAuditAgent(make_mock_provider())
    repos = [make_repo(full_name=f"user/r{i}") for i in range(5)]
    result = await agent.run(repos)
    assert isinstance(result["summary"], str)
    assert len(result["summary"]) > 10


@pytest.mark.asyncio
async def test_run_ai_failure_fallback():
    """When AI call fails, should use fallback analysis without crashing."""
    provider = MagicMock()
    provider.complete = AsyncMock(side_effect=Exception("API error"))
    agent = SecurityAuditAgent(provider)

    repos = [make_repo(full_name="user/repo")]
    result = await agent.run(repos)
    # Should still return valid result
    assert result["total_repos_audited"] == 1
    assert "ai_analysis" in result
    assert "overall_risk_assessment" in result["ai_analysis"]
