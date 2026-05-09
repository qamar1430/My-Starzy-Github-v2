"""
Tests for ReadmeGeneratorAgent — markdown generation and progress tracking.
"""
import pytest
import sys
import os
from unittest.mock import MagicMock
from datetime import datetime

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from backend.agents.readme_generator_agent import ReadmeGeneratorAgent
from backend.core.orchestrator import AgentTask

# ─── Fixtures ─────────────────────────────────────────────────────────────────

@pytest.fixture
def mock_ai_manager():
    return MagicMock()

@pytest.fixture
def mock_pm():
    pm = MagicMock()
    pm.is_task_completed.return_value = False
    return pm

@pytest.fixture
def agent(mock_ai_manager, mock_pm):
    return ReadmeGeneratorAgent(ai_manager=mock_ai_manager, progress_manager=mock_pm)

@pytest.fixture
def sample_repos():
    return [
        {
            "id": 1,
            "full_name": "user/repo1",
            "name": "repo1",
            "description": "A Python repo",
            "language": "Python",
            "stars": 1500,
            "url": "https://github.com/user/repo1"
        },
        {
            "id": 2,
            "full_name": "user/repo2",
            "name": "repo2",
            "description": "A JS repo",
            "language": "JavaScript",
            "stars": 500,
            "url": "https://github.com/user/repo2"
        }
    ]

@pytest.fixture
def sample_task(sample_repos):
    return AgentTask(
        task_id="task_123",
        agent_name="readme_generator",
        payload={
            "repos": sample_repos,
            "summaries": {"summarize_1": {"summary": "A great python repo."}},
            "categories": {
                "Backend": {
                    "description": "Backend tools",
                    "repos": ["user/repo1"]
                }
            },
            "recommendations": {},
            "username": "testuser",
            "session_id": "session_123"
        }
    )

# ─── Tests ────────────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_run_with_raw_repos_list(agent, sample_repos):
    """Test calling run() with a list of repos (bypassing AgentTask)."""
    categories = {"Backend": {"description": "Backend", "repos": ["user/repo1"]}}
    result = await agent.run(
        task_or_repos=sample_repos,
        summaries={},
        categories=categories,
        recommendations={},
        username="testuser"
    )

    assert isinstance(result, dict)
    assert "readme" in result
    assert "generated_at" in result
    assert result["repo_count"] == 2

    readme = result["readme"]
    assert "# ⭐ testuser's Curated GitHub Stars" in readme
    assert "user/repo1" in readme
    assert "user/repo2" in readme

@pytest.mark.asyncio
async def test_run_with_agent_task_success(agent, sample_task, mock_pm):
    """Test successful generation through the AgentTask interface."""
    result = await agent.run(sample_task)

    # Verify PM interactions
    mock_pm.is_task_completed.assert_called_once_with("session_123", "generate_readme")
    mock_pm.start_task.assert_called_once_with("session_123", "generate_readme")
    mock_pm.complete_task.assert_called_once()

    assert result.success is True
    assert result.task_id == "task_123"
    assert result.agent_name == "readme_generator"
    assert "readme" in result.data
    assert result.data["repo_count"] == 2

@pytest.mark.asyncio
async def test_run_with_agent_task_already_completed(agent, sample_task, mock_pm):
    """Test skipping generation if task is already completed."""
    # Simulate already completed task
    mock_pm.is_task_completed.return_value = True
    cached_data = {"readme": "CACHED_README", "repo_count": 2}
    mock_pm.get_task_result.return_value = cached_data

    result = await agent.run(sample_task)

    # Verify we returned early
    mock_pm.is_task_completed.assert_called_once_with("session_123", "generate_readme")
    mock_pm.get_task_result.assert_called_once_with("session_123", "generate_readme")
    mock_pm.start_task.assert_not_called()
    mock_pm.complete_task.assert_not_called()

    assert result.success is True
    assert result.data == cached_data
    assert result.duration_ms == 0

@pytest.mark.asyncio
async def test_run_with_agent_task_failure(agent, sample_task, mock_pm, mocker):
    """Test exception handling during README generation."""
    # Force _generate_readme to raise an exception
    mocker.patch.object(agent, '_generate_readme', side_effect=Exception("Generation failed"))

    result = await agent.run(sample_task)

    # Verify PM fail was called
    mock_pm.fail_task.assert_called_once_with("session_123", "generate_readme", "Generation failed")
    mock_pm.complete_task.assert_not_called()

    assert result.success is False
    assert result.error == "Generation failed"

def test_generate_readme_formatting(agent, sample_repos):
    """Test the internal markdown generation formatting."""
    summaries = {"summarize_1": {"summary": "A very concise summary."}}
    categories = {
        "Data Science": {"description": "DS tools", "repos": ["user/repo1"]}
    }
    recommendations = {
        "user_profile": {"developer_type": "Data Engineer", "skill_level": "advanced", "focus_areas": ["Python", "Data"]},
        "recommendations": [{"full_name": "user/rec1", "reason": "Because you like data."}],
        "collection_insights": {"overall_assessment": "Great collection.", "diversity_score": 8, "recency_score": 7, "quality_score": 9}
    }

    readme = agent._generate_readme(
        repos=sample_repos,
        summaries=summaries,
        categories=categories,
        recommendations=recommendations,
        username="awesome_dev"
    )

    # Check general stats
    assert "⭐ awesome_dev's Curated GitHub Stars" in readme
    assert "Total Starred | **2**" in readme
    assert "Total Stars Given | **2,000**" in readme # 1500 + 500

    # Check categories
    assert "### Data Science" in readme
    assert "> DS tools" in readme
    assert "A very concise summary." in readme # Custom summary

    # Check recommendations
    assert "### 👤 Your Developer Profile" in readme
    assert "Data Engineer" in readme
    assert "Advanced" in readme
    assert "### 🔍 Repos You Might Have Missed" in readme
    assert "Because you like data." in readme

    # Check collection insights
    assert "### 📈 Collection Assessment" in readme
    assert "Great collection." in readme
    assert "⭐⭐⭐⭐⭐⭐⭐⭐/10" in readme # Diversity score 8
