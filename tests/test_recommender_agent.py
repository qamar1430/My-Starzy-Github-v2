import pytest
from unittest.mock import AsyncMock, MagicMock, patch

from backend.agents.recommender_agent import RecommenderAgent
from backend.core.orchestrator import AgentTask

@pytest.fixture
def mock_managers():
    ai_manager = MagicMock()
    progress_manager = MagicMock()
    return ai_manager, progress_manager

@pytest.fixture
def agent(mock_managers):
    ai, pm = mock_managers
    return RecommenderAgent(ai, pm)

@pytest.mark.asyncio
async def test_run_with_repos_list(agent):
    """Test that passing a list of repos routes to _generate_recommendations."""
    repos = [{"full_name": "user/repo"}]
    summaries = {"some": "summary"}
    expected_result = {"recommendations": []}

    with patch.object(agent, "_generate_recommendations", new_callable=AsyncMock) as mock_gen, \
         patch.object(agent, "_run_task", new_callable=AsyncMock) as mock_task:

        mock_gen.return_value = expected_result

        result = await agent.run(repos, summaries)

        mock_gen.assert_called_once_with(repos, summaries)
        mock_task.assert_not_called()
        assert result == expected_result

@pytest.mark.asyncio
async def test_run_with_repos_list_default_summaries(agent):
    """Test that passing a list of repos uses default summaries if None is provided."""
    repos = [{"full_name": "user/repo"}]
    expected_result = {"recommendations": []}

    with patch.object(agent, "_generate_recommendations", new_callable=AsyncMock) as mock_gen, \
         patch.object(agent, "_run_task", new_callable=AsyncMock) as mock_task:

        mock_gen.return_value = expected_result

        result = await agent.run(repos)

        mock_gen.assert_called_once_with(repos, {})
        mock_task.assert_not_called()
        assert result == expected_result

@pytest.mark.asyncio
async def test_run_with_agent_task(agent):
    """Test that passing an AgentTask routes to _run_task."""
    task = AgentTask(
        task_id="task_1",
        agent_name="recommender",
        payload={"repos": []}
    )
    expected_result = MagicMock()

    with patch.object(agent, "_generate_recommendations", new_callable=AsyncMock) as mock_gen, \
         patch.object(agent, "_run_task", new_callable=AsyncMock) as mock_task:

        mock_task.return_value = expected_result

        result = await agent.run(task)

        mock_task.assert_called_once_with(task)
        mock_gen.assert_not_called()
        assert result == expected_result

@pytest.mark.asyncio
async def test_run_task_success(agent):
    """Test that _run_task completes successfully and saves progress."""
    repos = [{"full_name": "user/repo", "language": "Python"}]
    categories = {"Web": {}}
    session_id = "test_session"
    task = AgentTask(
        task_id="recommend_all",
        agent_name="recommender",
        payload={"repos": repos, "categories": categories, "session_id": session_id}
    )

    expected_recommendations = {"recommendations": [{"full_name": "user/new_repo"}]}

    with patch.object(agent, "_generate_recommendations", new_callable=AsyncMock) as mock_gen:
        mock_gen.return_value = expected_recommendations

        agent.pm.is_task_completed.return_value = False

        result = await agent._run_task(task)

        agent.pm.is_task_completed.assert_called_once_with(session_id, "recommend_all")
        agent.pm.start_task.assert_called_once_with(session_id, "recommend_all")
        mock_gen.assert_called_once_with(repos, categories)
        agent.pm.complete_task.assert_called_once_with(session_id, "recommend_all", result=expected_recommendations)

        assert result.success is True
        assert result.data == expected_recommendations
        assert result.error is None
        assert result.task_id == task.task_id

@pytest.mark.asyncio
async def test_run_task_already_completed(agent):
    """Test that _run_task skips generation if the task is already completed."""
    session_id = "test_session"
    task = AgentTask(
        task_id="recommend_all",
        agent_name="recommender",
        payload={"repos": [], "categories": {}, "session_id": session_id}
    )

    cached_result = {"recommendations": [{"full_name": "user/cached"}]}

    with patch.object(agent, "_generate_recommendations", new_callable=AsyncMock) as mock_gen:
        agent.pm.is_task_completed.return_value = True
        agent.pm.get_task_result.return_value = cached_result

        result = await agent._run_task(task)

        agent.pm.is_task_completed.assert_called_once_with(session_id, "recommend_all")
        agent.pm.get_task_result.assert_called_once_with(session_id, "recommend_all")
        agent.pm.start_task.assert_not_called()
        mock_gen.assert_not_called()
        agent.pm.complete_task.assert_not_called()

        assert result.success is True
        assert result.data == cached_result
        assert result.duration_ms == 0

@pytest.mark.asyncio
async def test_run_task_failure(agent):
    """Test that _run_task handles exceptions properly."""
    session_id = "test_session"
    task = AgentTask(
        task_id="recommend_all",
        agent_name="recommender",
        payload={"repos": [], "categories": {}, "session_id": session_id}
    )

    error_msg = "API failure"

    with patch.object(agent, "_generate_recommendations", new_callable=AsyncMock) as mock_gen:
        mock_gen.side_effect = Exception(error_msg)
        agent.pm.is_task_completed.return_value = False

        result = await agent._run_task(task)

        agent.pm.start_task.assert_called_once_with(session_id, "recommend_all")
        mock_gen.assert_called_once()
        agent.pm.complete_task.assert_not_called()
        agent.pm.fail_task.assert_called_once_with(session_id, "recommend_all", error_msg)

        assert result.success is False
        assert result.data is None
        assert result.error == error_msg
