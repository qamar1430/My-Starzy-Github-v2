import pytest
import sys
import os
from unittest.mock import AsyncMock, MagicMock

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from backend.agents.recommender_agent import RecommenderAgent
from backend.core.orchestrator import AgentTask

@pytest.fixture
def mock_ai_manager():
    return MagicMock()

@pytest.fixture
def mock_progress_manager():
    return MagicMock()

@pytest.fixture
def agent(mock_ai_manager, mock_progress_manager):
    return RecommenderAgent(ai_manager=mock_ai_manager, progress_manager=mock_progress_manager)

@pytest.mark.asyncio
async def test_run_with_agent_task(agent, mocker):
    task = AgentTask(task_id="task1", agent_name="recommender", payload={"repos": [], "categories": {}, "session_id": "sess1"})

    mock_run_task = mocker.patch.object(agent, '_run_task', new_callable=AsyncMock)
    mock_run_task.return_value = "task_result"

    result = await agent.run(task)

    mock_run_task.assert_awaited_once_with(task)
    assert result == "task_result"

@pytest.mark.asyncio
async def test_run_with_repos_and_summaries(agent, mocker):
    repos = [{"id": 1, "name": "repo1"}]
    summaries = {"repo1": "summary"}

    mock_gen_rec = mocker.patch.object(agent, '_generate_recommendations', new_callable=AsyncMock)
    mock_gen_rec.return_value = "gen_result"

    result = await agent.run(repos, summaries=summaries)

    mock_gen_rec.assert_awaited_once_with(repos, summaries)
    assert result == "gen_result"

@pytest.mark.asyncio
async def test_run_with_repos_no_summaries(agent, mocker):
    repos = [{"id": 1, "name": "repo1"}]

    mock_gen_rec = mocker.patch.object(agent, '_generate_recommendations', new_callable=AsyncMock)
    mock_gen_rec.return_value = "gen_result"

    result = await agent.run(repos)

    mock_gen_rec.assert_awaited_once_with(repos, {})
    assert result == "gen_result"
