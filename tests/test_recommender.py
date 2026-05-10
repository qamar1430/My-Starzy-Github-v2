import pytest
import json
from unittest.mock import AsyncMock, MagicMock
from backend.agents.recommender_agent import RecommenderAgent
from backend.core.orchestrator import AgentTask, AgentResult
from backend.providers.base import AIResponse
from backend.providers.manager import AIProviderManager
from backend.core.progress_manager import ProgressManager

def make_mock_provider(response_text=None):
    if response_text is None:
        response_text = json.dumps({
            "user_profile": {"primary_interests": ["AI"]},
            "recommendations": [],
            "knowledge_gaps": [],
            "collection_insights": {}
        })
    provider = MagicMock()
    provider.complete = AsyncMock(return_value=AIResponse(
        content=response_text,
        provider="mock",
        model="mock-model",
    ))
    return provider

def make_mock_pm():
    pm = MagicMock(spec=ProgressManager)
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
        "language": "Python",
        "stars": 500,
        "topics": ["ai"]
    }
    defaults.update(kwargs)
    return defaults

@pytest.mark.asyncio
async def test_run_direct_interface():
    agent = RecommenderAgent(make_mock_provider(), make_mock_pm())
    repos = [make_repo()]

    # Run via direct interface
    result = await agent.run(repos)

    # Should bypass _run_task and directly return the parsed JSON dict
    assert isinstance(result, dict)
    assert "user_profile" in result
    assert result["ai_provider"] == "mock"
    assert result["ai_model"] == "mock-model"

@pytest.mark.asyncio
async def test_run_with_agent_task():
    pm = make_mock_pm()
    agent = RecommenderAgent(make_mock_provider(), pm)
    task = AgentTask(
        task_id="test_task",
        agent_name="recommender",
        payload={"repos": [make_repo()], "session_id": "test_session"}
    )

    result = await agent.run(task)

    assert isinstance(result, AgentResult)
    assert result.success is True
    assert result.data["ai_provider"] == "mock"

    # Ensure progress manager was updated correctly
    pm.start_task.assert_called_once_with("test_session", "recommend_all")
    pm.complete_task.assert_called_once_with("test_session", "recommend_all", result=result.data)

@pytest.mark.asyncio
async def test_run_task_cached():
    pm = make_mock_pm()
    cached_data = {"user_profile": {"primary_interests": ["Cached Interest"]}}
    pm.is_task_completed.return_value = True
    pm.get_task_result.return_value = cached_data

    provider = make_mock_provider()
    agent = RecommenderAgent(provider, pm)
    task = AgentTask(
        task_id="test_task",
        agent_name="recommender",
        payload={"repos": [make_repo()], "session_id": "test_session"}
    )

    result = await agent.run(task)

    assert isinstance(result, AgentResult)
    assert result.success is True
    assert result.data == cached_data

    # AI provider shouldn't be called if cached
    provider.complete.assert_not_called()
    pm.start_task.assert_not_called()

@pytest.mark.asyncio
async def test_run_task_failure():
    pm = make_mock_pm()
    provider = make_mock_provider()
    provider.complete.side_effect = Exception("API error")

    agent = RecommenderAgent(provider, pm)
    task = AgentTask(
        task_id="test_task",
        agent_name="recommender",
        payload={"repos": [make_repo()], "session_id": "test_session"}
    )

    result = await agent.run(task)

    assert isinstance(result, AgentResult)
    assert result.success is False
    assert "API error" in result.error

    # Verify failure recorded
    pm.fail_task.assert_called_once_with("test_session", "recommend_all", "API error")

@pytest.mark.asyncio
async def test_generate_recommendations_markdown_json():
    # Test that codeblock stripping works
    json_data = {"user_profile": {"primary_interests": ["Markdown"]}}
    markdown_response = f"```json\n{json.dumps(json_data)}\n```"

    agent = RecommenderAgent(make_mock_provider(markdown_response), make_mock_pm())

    result = await agent._generate_recommendations([make_repo()], {})
    assert result["user_profile"]["primary_interests"] == ["Markdown"]
