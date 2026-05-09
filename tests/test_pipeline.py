import pytest
from unittest.mock import AsyncMock, MagicMock
from backend.pipeline import StarzyPipeline

@pytest.mark.asyncio
async def test_parallel_summarize_error_path():
    # Setup mocks
    mock_ai = MagicMock()
    mock_pm = MagicMock()
    mock_pm.is_task_completed.return_value = False

    pipeline = StarzyPipeline(ai=mock_ai, pm=mock_pm)

    # Mock summarizer to raise an exception
    pipeline.summarizer = AsyncMock()
    pipeline.summarizer.summarize_repo.side_effect = Exception("Test summarization error")

    # Input data
    repos = [{"id": 123, "full_name": "test/repo"}]
    session_id = "test_session"

    # Run the method
    summaries = await pipeline._parallel_summarize(
        repos=repos,
        session_id=session_id,
        concurrency=1,
        username="testuser"
    )

    # Assertions
    assert summaries == {} # No summaries should be added

    # Verify pm.fail_task was called with correct arguments
    mock_pm.fail_task.assert_called_once_with(
        session_id,
        "summarize_123",
        "Test summarization error"
    )
