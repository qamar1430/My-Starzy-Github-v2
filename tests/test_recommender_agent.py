"""
Tests for RecommenderAgent logic.
"""
import pytest
import os
import sys
from unittest.mock import AsyncMock, MagicMock

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from backend.agents.recommender_agent import RecommenderAgent
from backend.core.orchestrator import AgentTask, AgentResult
from backend.providers.base import AIResponse
from backend.providers.manager import AIProviderManager

# ─── Fixtures ─────────────────────────────────────────────────────────────────

@pytest.fixture
def mock_provider():
    provider = MagicMock()
    provider.complete = AsyncMock(return_value=AIResponse(
        content='{"recommendations": [{"full_name": "test/repo"}], "user_profile": {"primary_interests": ["test"]}}',
        provider="mock",
        model="mock-model",
    ))
    return provider

@pytest.fixture
def mock_ai_manager(mock_provider):
    manager = MagicMock(spec=AIProviderManager)
    manager.complete = mock_provider.complete
    return manager

@pytest.fixture
def mock_progress_manager():
    pm = MagicMock()
    pm.is_task_completed = MagicMock(return_value=False)
    pm.get_task_result = MagicMock(return_value=None)
    pm.start_task = MagicMock()
    pm.complete_task = MagicMock()
    pm.fail_task = MagicMock()
    return pm

# ─── Test Cases ───────────────────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_run_with_direct_args(mock_ai_manager, mock_progress_manager):
    """Test the direct interface: run(repos, summaries)."""
    agent = RecommenderAgent(mock_ai_manager, mock_progress_manager)
    repos = [{"full_name": "x/y", "language": "Python"}]

    result = await agent.run(repos, summaries={})

    assert isinstance(result, dict)
    assert "recommendations" in result
    assert result["recommendations"][0]["full_name"] == "test/repo"
    assert result["ai_provider"] == "mock"
    assert result["ai_model"] == "mock-model"

@pytest.mark.asyncio
async def test_run_with_agent_task_fresh(mock_ai_manager, mock_progress_manager):
    """Test the AgentTask interface when the task is not yet cached."""
    agent = RecommenderAgent(mock_ai_manager, mock_progress_manager)
    task = AgentTask(
        task_id="t1",
        agent_name="recommender",
        payload={"repos": [{"full_name": "x/y"}], "session_id": "sid_123"}
    )

    mock_progress_manager.is_task_completed.return_value = False

    result = await agent.run(task)

    assert isinstance(result, AgentResult)
    assert result.success is True
    assert result.task_id == "t1"
    assert "recommendations" in result.data

    # Verify PM lifecycle calls
    mock_progress_manager.start_task.assert_called_once_with("sid_123", "recommend_all")
    mock_progress_manager.complete_task.assert_called_once_with("sid_123", "recommend_all", result=result.data)
    mock_progress_manager.fail_task.assert_not_called()

@pytest.mark.asyncio
async def test_run_with_agent_task_cached(mock_ai_manager, mock_progress_manager):
    """Test the AgentTask interface when the task is already cached."""
    agent = RecommenderAgent(mock_ai_manager, mock_progress_manager)
    task = AgentTask(
        task_id="t2",
        agent_name="recommender",
        payload={"repos": [{"full_name": "x/y"}], "session_id": "sid_456"}
    )

    # Setup cache hit
    mock_progress_manager.is_task_completed.return_value = True
    cached_data = {"recommendations": [{"full_name": "cached/repo"}]}
    mock_progress_manager.get_task_result.return_value = cached_data

    result = await agent.run(task)

    assert isinstance(result, AgentResult)
    assert result.success is True
    assert result.task_id == "t2"
    assert result.data == cached_data

    # Verify PM logic - should skip generating
    mock_progress_manager.get_task_result.assert_called_once_with("sid_456", "recommend_all")
    mock_progress_manager.start_task.assert_not_called()
    mock_progress_manager.complete_task.assert_not_called()

@pytest.mark.asyncio
async def test_run_with_agent_task_error(mock_ai_manager, mock_progress_manager):
    """Test the AgentTask interface when the generation fails."""
    # Force the provider to raise an exception
    mock_ai_manager.complete.side_effect = Exception("API Error")

    agent = RecommenderAgent(mock_ai_manager, mock_progress_manager)
    task = AgentTask(
        task_id="t3",
        agent_name="recommender",
        payload={"repos": [{"full_name": "x/y"}], "session_id": "sid_789"}
    )

    mock_progress_manager.is_task_completed.return_value = False

    result = await agent.run(task)

    assert isinstance(result, AgentResult)
    assert result.success is False
    assert result.error == "API Error"

    # Verify PM lifecycle calls for failure
    mock_progress_manager.start_task.assert_called_once_with("sid_789", "recommend_all")
    mock_progress_manager.complete_task.assert_not_called()
    mock_progress_manager.fail_task.assert_called_once_with("sid_789", "recommend_all", "API Error")
