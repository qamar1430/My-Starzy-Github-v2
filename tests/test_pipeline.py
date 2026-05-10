import pytest
import asyncio
import sys
import os
from unittest.mock import AsyncMock, MagicMock

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from backend.pipeline import StarzyPipeline
from backend.core.progress_manager import ProgressManager
from backend.providers.manager import AIProviderManager

@pytest.fixture
def mock_pipeline():
    ai = MagicMock(spec=AIProviderManager)
    pm = MagicMock(spec=ProgressManager)
    pipeline = StarzyPipeline(ai, pm, github_token="mock_token")
    return pipeline

@pytest.mark.asyncio
async def test_parallel_summarize_error_path(mock_pipeline):
    # Setup the mocks
    repos = [{"id": 1, "full_name": "user/repo1"}]
    session_id = "test-session"
    username = "test-user"

    # Progress manager is not tracking this task as completed
    mock_pipeline.pm.is_task_completed.return_value = False

    # Mock the summarizer to raise an exception
    mock_pipeline.summarizer.summarize_repo = AsyncMock(side_effect=Exception("API Error"))

    # Run the method
    summaries = await mock_pipeline._parallel_summarize(
        repos=repos,
        session_id=session_id,
        concurrency=1,
        username=username
    )

    # Assertions
    # 1. The exception shouldn't crash the program
    assert summaries == {}  # Empty dict because it failed

    # 2. PM should have started the task
    mock_pipeline.pm.start_task.assert_called_with(session_id, "summarize_1")

    # 3. PM should have failed the task with the exception message
    mock_pipeline.pm.fail_task.assert_called_with(session_id, "summarize_1", "API Error")

    # 4. complete_task should not have been called
    mock_pipeline.pm.complete_task.assert_not_called()
