import pytest
import asyncio
from unittest import mock
from unittest.mock import MagicMock, AsyncMock

from backend.pipeline import StarzyPipeline
from backend.core.progress_manager import ProgressManager

@pytest.fixture
def mock_pipeline():
    pm = MagicMock(spec=ProgressManager)

    # We use a simple mock for AIProviderManager
    ai = MagicMock()
    ai.available_count.return_value = 1

    # mock pm methods
    pm.is_task_completed.return_value = False
    pm.find_resumable_session.return_value = None
    pm.get_progress_summary.return_value = {}

    pipeline = StarzyPipeline(ai, pm)

    # mock agents
    pipeline.github_agent.fetch_stars = AsyncMock(return_value=[{"name": "repo1", "owner": {"login": "test"}}])
    pipeline._parallel_summarize = AsyncMock(return_value=[{"repo": "repo1", "summary": "test"}])

    # We want to test run_stage error handling in parallel analysis
    # Let's mock categorizer.run to raise an exception
    pipeline.categorizer.run = AsyncMock(side_effect=Exception("Test error in categorizer"))

    # The others can return successfully
    pipeline.trend_analyst.run = AsyncMock(return_value={"trend": "test"})
    pipeline.recommender.run = AsyncMock(return_value={"rec": "test"})
    pipeline.security_auditor.run = AsyncMock(return_value={"sec": "test"})
    pipeline.readability_scorer.run = AsyncMock(return_value={"read": "test"})
    pipeline.readme_generator.run = AsyncMock(return_value="readme")

    return pipeline, pm

@pytest.mark.asyncio
async def test_run_stage_error_path(mock_pipeline):
    """
    Test that an exception in a parallel stage correctly triggers pm.fail_task
    and doesn't crash the entire pipeline run.
    """
    pipeline, pm = mock_pipeline

    # consume the async generator
    async for event in pipeline.run("testuser"):
        pass

    # check that fail_task was called with the exception string for 'categorize'
    pm.fail_task.assert_any_call(mock.ANY, "categorize", "Test error in categorizer")

    # Because run_stage swallows the error and returns {}, the generator for the readme
    # shouldn't fail due to this error, meaning pipeline completes.
    pm.update_session_status.assert_any_call(mock.ANY, "completed")
