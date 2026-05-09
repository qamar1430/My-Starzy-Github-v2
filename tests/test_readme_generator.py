import pytest
from unittest.mock import MagicMock
from backend.agents.readme_generator_agent import ReadmeGeneratorAgent
from backend.core.orchestrator import AgentTask

@pytest.fixture
def mock_ai_manager():
    return MagicMock()

@pytest.fixture
def mock_progress_manager():
    pm = MagicMock()
    pm.is_task_completed.return_value = False
    return pm

@pytest.fixture
def agent(mock_ai_manager, mock_progress_manager):
    return ReadmeGeneratorAgent(ai_manager=mock_ai_manager, progress_manager=mock_progress_manager)

@pytest.fixture
def sample_repos():
    return [
        {
            "id": 1,
            "full_name": "test/repo1",
            "description": "A cool test repo",
            "language": "Python",
            "stars": 150
        },
        {
            "id": 2,
            "full_name": "test/repo2",
            "description": "Another awesome repo",
            "language": "TypeScript",
            "stars": 300
        }
    ]

@pytest.fixture
def sample_task(sample_repos):
    return AgentTask(
        task_id="test_task_1",
        agent_name="readme_generator",
        payload={
            "session_id": "test_session_123",
            "repos": sample_repos,
            "summaries": {
                "summarize_1": {"summary": "A Python test repository"}
            },
            "categories": {
                "Testing Tools": {
                    "description": "Tools used for testing",
                    "repos": ["test/repo1"]
                }
            },
            "recommendations": {
                "user_profile": {"developer_type": "Backend Engineer"},
                "recommendations": [{"full_name": "new/repo", "reason": "Looks good"}]
            },
            "username": "TestUser"
        }
    )

@pytest.mark.asyncio
async def test_run_direct_interface(agent, sample_repos):
    """Test the direct calling interface: run(repos, summaries, ...) returns a dict."""
    categories = {
        "Cool Stuff": {"description": "Neat tools", "repos": ["test/repo2"]}
    }

    result = await agent.run(
        task_or_repos=sample_repos,
        categories=categories,
        username="DirectUser"
    )

    assert isinstance(result, dict)
    assert "readme" in result
    assert "generated_at" in result
    assert result["repo_count"] == 2

    readme = result["readme"]
    # Check that basic Markdown elements are populated correctly
    assert "DirectUser's Curated GitHub Stars" in readme
    assert "test/repo1" in readme
    assert "test/repo2" in readme
    assert "Cool Stuff" in readme

@pytest.mark.asyncio
async def test_run_task_interface_happy_path(agent, sample_task, mock_progress_manager):
    """Test standard execution with an AgentTask."""
    result = await agent.run(sample_task)

    # Assert successful completion
    assert result.success is True
    assert result.task_id == "test_task_1"
    assert result.agent_name == "readme_generator"
    assert isinstance(result.data, dict)
    assert "readme" in result.data

    # Verify the generated readme contents
    readme = result.data["readme"]
    assert "TestUser's Curated GitHub Stars" in readme
    assert "Testing Tools" in readme
    assert "Backend Engineer" in readme

    # Verify that the ProgressManager was called correctly
    mock_progress_manager.start_task.assert_called_once_with("test_session_123", "generate_readme")
    mock_progress_manager.complete_task.assert_called_once()
    args, kwargs = mock_progress_manager.complete_task.call_args
    assert args[0] == "test_session_123"
    assert args[1] == "generate_readme"
    assert "result" in kwargs
    assert kwargs["result"] == result.data

@pytest.mark.asyncio
async def test_run_task_interface_cached(agent, sample_task, mock_progress_manager):
    """Test that a completed task skips generation and returns cached data."""
    # Setup cache
    mock_progress_manager.is_task_completed.return_value = True
    cached_data = {"readme": "# Cached README", "generated_at": "yesterday", "repo_count": 2}
    mock_progress_manager.get_task_result.return_value = cached_data

    result = await agent.run(sample_task)

    assert result.success is True
    assert result.data == cached_data
    assert result.duration_ms == 0

    # Ensure start_task and complete_task were NOT called
    mock_progress_manager.start_task.assert_not_called()
    mock_progress_manager.complete_task.assert_not_called()

@pytest.mark.asyncio
async def test_run_task_interface_error_handling(agent, sample_task, mock_progress_manager, monkeypatch):
    """Test error handling when generation fails."""
    # Force an error in _generate_readme
    def mock_generate(*args, **kwargs):
        raise ValueError("Simulated generation error")

    monkeypatch.setattr(agent, "_generate_readme", mock_generate)

    result = await agent.run(sample_task)

    assert result.success is False
    assert result.error == "Simulated generation error"

    # Verify fail_task was called with the error
    mock_progress_manager.fail_task.assert_called_once_with(
        "test_session_123", "generate_readme", "Simulated generation error"
    )
    mock_progress_manager.complete_task.assert_not_called()
