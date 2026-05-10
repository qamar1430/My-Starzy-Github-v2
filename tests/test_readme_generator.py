import pytest
import asyncio
from unittest.mock import MagicMock, patch
import sys
import os

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from backend.agents.readme_generator_agent import ReadmeGeneratorAgent
from backend.core.orchestrator import AgentTask

@pytest.fixture
def mock_pm():
    pm = MagicMock()
    pm.is_task_completed.return_value = False
    return pm

@pytest.fixture
def mock_am():
    am = MagicMock()
    return am

def test_generate_readme_string_content(mock_am, mock_pm):
    agent = ReadmeGeneratorAgent(ai_manager=mock_am, progress_manager=mock_pm)
    repos = [
        {"id": 1, "full_name": "user/repo1", "stars": 100, "language": "Python", "description": "Desc 1"},
        {"id": 2, "full_name": "user/repo2", "stars": 50, "language": "JavaScript", "description": "Desc 2"},
    ]
    categories = {
        "Backend": {"repos": ["user/repo1"], "description": "Backend tools"},
        "Frontend": {"repos": ["user/repo2"], "description": "Frontend tools"},
    }
    summaries = {
        "summarize_1": {"summary": "Summary 1"},
        "summarize_2": {"summary": "Summary 2"}
    }
    recommendations = {
        "user_profile": {"developer_type": "Full Stack", "skill_level": "advanced", "focus_areas": ["Web"]},
        "recommendations": [{"full_name": "user/repo3", "reason": "Reason 3"}],
        "collection_insights": {"overall_assessment": "Good", "diversity_score": 8, "recency_score": 7, "quality_score": 9}
    }

    readme = agent._generate_readme(repos, summaries, categories, recommendations, "testuser")

    assert "testuser's Curated GitHub Stars" in readme
    assert "user/repo1" in readme
    assert "user/repo2" in readme
    assert "Summary 1" in readme
    assert "Summary 2" in readme
    assert "Backend tools" in readme
    assert "Frontend tools" in readme
    assert "user/repo3" in readme
    assert "Reason 3" in readme
    assert "Full Stack" in readme

@pytest.mark.asyncio
async def test_run_with_task(mock_am, mock_pm):
    agent = ReadmeGeneratorAgent(ai_manager=mock_am, progress_manager=mock_pm)
    task = AgentTask(
        task_id="test_task",
        agent_name="readme_generator",
        payload={
            "session_id": "test_session",
            "repos": [{"id": 1, "full_name": "user/repo1"}],
            "username": "testuser"
        }
    )

    result = await agent.run(task)

    assert result.success is True
    assert "readme" in result.data
    assert "testuser's Curated GitHub Stars" in result.data["readme"]
    mock_pm.start_task.assert_called_once()
    mock_pm.complete_task.assert_called_once()

@pytest.mark.asyncio
async def test_run_direct_arguments(mock_am, mock_pm):
    agent = ReadmeGeneratorAgent(ai_manager=mock_am, progress_manager=mock_pm)
    repos = [{"id": 1, "full_name": "user/repo1"}]

    result = await agent.run(repos, username="testuser")

    assert "readme" in result
    assert "testuser's Curated GitHub Stars" in result["readme"]

@pytest.mark.asyncio
async def test_run_task_already_completed(mock_am, mock_pm):
    mock_pm.is_task_completed.return_value = True
    mock_pm.get_task_result.return_value = {"readme": "Cached README"}

    agent = ReadmeGeneratorAgent(ai_manager=mock_am, progress_manager=mock_pm)
    task = AgentTask(
        task_id="test_task",
        agent_name="readme_generator",
        payload={
            "session_id": "test_session",
            "repos": [{"id": 1, "full_name": "user/repo1"}],
        }
    )

    result = await agent.run(task)

    assert result.success is True
    assert result.data["readme"] == "Cached README"
    mock_pm.start_task.assert_not_called()

@pytest.mark.asyncio
async def test_run_task_exception(mock_am, mock_pm):
    agent = ReadmeGeneratorAgent(ai_manager=mock_am, progress_manager=mock_pm)
    agent._generate_readme = MagicMock(side_effect=Exception("Test Error"))

    task = AgentTask(
        task_id="test_task",
        agent_name="readme_generator",
        payload={
            "session_id": "test_session",
            "repos": [{"id": 1, "full_name": "user/repo1"}],
        }
    )

    result = await agent.run(task)

    assert result.success is False
    assert result.error == "Test Error"
    mock_pm.fail_task.assert_called_once()
