import pytest
from unittest.mock import AsyncMock, MagicMock
from backend.pipeline import StarzyPipeline

@pytest.mark.asyncio
async def test_pipeline_main_catch_block():
    ai_mock = MagicMock()
    # Mock available_count to return an integer so min() doesn't fail
    ai_mock.available_count.return_value = 5

    pm_mock = MagicMock()
    pm_mock.find_resumable_session.return_value = None
    pm_mock.get_session.return_value = None

    pipeline = StarzyPipeline(ai_mock, pm_mock)

    # Mock one of the early stages to throw an unhandled exception
    pipeline.github_agent.fetch_stars = AsyncMock(side_effect=RuntimeError("Test exception in github_agent"))

    events = []
    with pytest.raises(RuntimeError) as exc_info:
        async for event in pipeline.run(username="test_user", session_id="test_session"):
            events.append(event)

    assert str(exc_info.value) == "Test exception in github_agent"

    # Now verify the error event was yielded
    assert len(events) > 0
    error_event = events[-1]
    assert error_event["type"] == "error"
    assert "Test exception in github_agent" in error_event["message"]

    # Verify PM was updated to failed
    pm_mock.update_session_status.assert_called_with("test_session", "failed")
