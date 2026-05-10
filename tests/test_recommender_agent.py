import pytest
import sys
import os
from unittest.mock import AsyncMock, MagicMock

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from backend.agents.recommender_agent import RecommenderAgent
from backend.core.orchestrator import AgentTask
from backend.providers.base import AIResponse

# ─── Fixtures ─────────────────────────────────────────────────────────────────

def make_mock_provider(response_text='{"user_profile": {"primary_interests": ["AI"]}, "recommendations": [{"full_name": "test/repo"}], "knowledge_gaps": [], "collection_insights": {}}'):
    provider = MagicMock()
    provider.complete = AsyncMock(return_value=AIResponse(
        content=response_text,
        provider="mock",
        model="mock-model",
    ))
    return provider

def make_mock_pm():
    pm = MagicMock()
    pm.is_task_completed = MagicMock(return_value=False)
    pm.get_task_result = MagicMock(return_value=None)
    pm.start_task = MagicMock()
    pm.complete_task = MagicMock()
    pm.fail_task = MagicMock()
    return pm

def make_repo(**kwargs):
    defaults = {
        "full_name": "user/repo",
        "name": "repo",
        "description": "A test repository",
        "language": "Python",
        "stars": 500,
        "topics": [],
    }
    defaults.update(kwargs)
    return defaults

# ─── Tests ────────────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_run_with_repos_list():
    """Test run() bypasses AgentTask overhead when called directly with repos."""
    provider = make_mock_provider()
    pm = make_mock_pm()
    agent = RecommenderAgent(provider, pm)

    repos = [make_repo()]

    # Called with direct list instead of AgentTask
    result = await agent.run(repos)

    assert isinstance(result, dict)
    assert "user_profile" in result
    assert result["user_profile"]["primary_interests"] == ["AI"]
    assert result["ai_provider"] == "mock"

    # ProgressManager should not be used
    pm.start_task.assert_not_called()
    pm.complete_task.assert_not_called()

@pytest.mark.asyncio
async def test_run_with_agent_task_already_completed():
    """Test run() with AgentTask returns cached result if already completed."""
    provider = make_mock_provider()
    pm = make_mock_pm()

    cached_data = {"user_profile": {"primary_interests": ["Cached Interest"]}}
    pm.is_task_completed.return_value = True
    pm.get_task_result.return_value = cached_data

    agent = RecommenderAgent(provider, pm)

    task = AgentTask(
        task_id="test_task_123",
        agent_name="recommender",
        payload={"repos": [make_repo()], "session_id": "test_session"}
    )

    result = await agent.run(task)

    assert result.success is True
    assert result.data == cached_data

    # Verify we hit the cache check
    pm.is_task_completed.assert_called_once_with("test_session", "recommend_all")
    pm.get_task_result.assert_called_once_with("test_session", "recommend_all")

    # Verify no new task was started
    pm.start_task.assert_not_called()
    provider.complete.assert_not_called()

@pytest.mark.asyncio
async def test_run_with_agent_task_success():
    """Test run() with AgentTask successfully executing."""
    provider = make_mock_provider()
    pm = make_mock_pm()

    # Ensure it's not completed so it actually runs
    pm.is_task_completed.return_value = False

    agent = RecommenderAgent(provider, pm)

    task = AgentTask(
        task_id="test_task_123",
        agent_name="recommender",
        payload={"repos": [make_repo()], "session_id": "test_session", "categories": {"AI": {}}}
    )

    result = await agent.run(task)

    assert result.success is True
    assert "user_profile" in result.data

    # Verify lifecycle methods were called
    pm.start_task.assert_called_once_with("test_session", "recommend_all")
    pm.complete_task.assert_called_once()

    # complete_task should be called with session_id, task_id, and result
    call_args = pm.complete_task.call_args[0]
    call_kwargs = pm.complete_task.call_args[1]
    assert call_args[0] == "test_session"
    assert call_args[1] == "recommend_all"
    assert "result" in call_kwargs

@pytest.mark.asyncio
async def test_run_with_agent_task_error():
    """Test run() handles errors gracefully and records failure."""
    provider = make_mock_provider()
    # Force provider to throw error
    provider.complete = AsyncMock(side_effect=Exception("Simulated AI Failure"))

    pm = make_mock_pm()
    pm.is_task_completed.return_value = False

    agent = RecommenderAgent(provider, pm)

    task = AgentTask(
        task_id="test_task_123",
        agent_name="recommender",
        payload={"repos": [make_repo()], "session_id": "test_session"}
    )

    result = await agent.run(task)

    assert result.success is False
    assert "Simulated AI Failure" in result.error

    # Verify failure was recorded
    pm.start_task.assert_called_once_with("test_session", "recommend_all")
    pm.fail_task.assert_called_once_with("test_session", "recommend_all", "Simulated AI Failure")
    pm.complete_task.assert_not_called()
