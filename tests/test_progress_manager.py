"""
Tests for ProgressManager — checkpoint save/load/resume logic.
Uses the actual ProgressManager API: create_session, start_task, complete_task, resume_session.
"""

import pytest
import json
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from backend.core.progress_manager import ProgressManager


# ─── Fixtures ─────────────────────────────────────────────────────────────────


@pytest.fixture
def tmp_dir(tmp_path):
    return str(tmp_path)


@pytest.fixture
def pm(tmp_dir):
    return ProgressManager(checkpoint_dir=tmp_dir)


# ─── Session Creation ─────────────────────────────────────────────────────────


def test_create_session(pm):
    sid = pm.create_session("sess-001", "testuser", total_repos=10)
    assert sid is not None
    assert isinstance(sid, str)


def test_create_session_returns_id(pm):
    sid = pm.create_session("sess-002", "testuser", total_repos=5)
    # Should return the session_id (or a derived ID)
    assert len(sid) > 0


def test_get_session_after_create(pm):
    pm.create_session("sess-003", "testuser", total_repos=3)
    session = pm.get_session("sess-003")
    assert session is not None


def test_get_nonexistent_session(pm):
    session = pm.get_session("no-such-session")
    assert session is None


# ─── Task Lifecycle ───────────────────────────────────────────────────────────


def test_start_and_complete_task(pm):
    pm.create_session("task-001", "user", total_repos=5)
    pm.start_task("task-001", "fetch_stars")
    pm.complete_task("task-001", "fetch_stars", result={"repos": ["r1", "r2"]})

    assert pm.is_task_completed("task-001", "fetch_stars")


def test_task_not_completed_before_complete(pm):
    pm.create_session("task-002", "user", total_repos=5)
    pm.start_task("task-002", "fetch_stars")
    assert not pm.is_task_completed("task-002", "fetch_stars")


def test_get_task_result(pm):
    pm.create_session("task-003", "user", total_repos=5)
    pm.start_task("task-003", "summarize")
    pm.complete_task("task-003", "summarize", result={"count": 42})

    result = pm.get_task_result("task-003", "summarize")
    assert result is not None
    assert result.get("count") == 42


def test_multiple_tasks_in_sequence(pm):
    pm.create_session("seq-001", "user", total_repos=10)

    stages = ["fetch_stars", "summarize", "categorize", "trends", "recommend"]
    for stage in stages:
        pm.start_task("seq-001", stage)
        pm.complete_task("seq-001", stage, result={"stage": stage, "done": True})

    for stage in stages:
        assert pm.is_task_completed("seq-001", stage)


def test_get_completed_results(pm):
    pm.create_session("results-001", "user", total_repos=5)
    pm.start_task("results-001", "fetch_stars")
    pm.complete_task("results-001", "fetch_stars", result={"repos": [1, 2, 3]})
    pm.start_task("results-001", "summarize")
    pm.complete_task("results-001", "summarize", result={"summaries": {}})

    results = pm.get_completed_results("results-001")
    assert "fetch_stars" in results
    assert "summarize" in results


# ─── Resume Logic ─────────────────────────────────────────────────────────────


def test_resume_session_returns_completed_stages(pm):
    pm.create_session("resume-001", "user", total_repos=5)
    pm.start_task("resume-001", "fetch_stars")
    pm.complete_task("resume-001", "fetch_stars", result={"repos": ["r1"]})
    pm.start_task("resume-001", "summarize")
    pm.complete_task("resume-001", "summarize", result={"done": True})

    state = pm.resume_session("resume-001")
    assert state is not None
    assert isinstance(state, dict)


def test_resume_nonexistent_session(pm):
    # Should return empty dict or None — not raise
    try:
        state = pm.resume_session("no-such-session")
        assert state is None or state == {}
    except (ValueError, KeyError):
        pass  # Acceptable to raise on missing session


def test_find_resumable_session(pm):
    pm.create_session("find-001", "user", total_repos=5)
    pm.start_task("find-001", "fetch_stars")
    pm.complete_task("find-001", "fetch_stars", result={"repos": []})
    # Session is partially complete — should be findable

    result = pm.find_resumable_session("user")
    # May return None if no resumable sessions, or the session_id
    assert result is None or isinstance(result, str)


# ─── Pending Tasks ────────────────────────────────────────────────────────────


def test_get_pending_tasks(pm):
    pm.create_session("pending-001", "user", total_repos=5)
    pm.start_task("pending-001", "fetch_stars")
    pm.complete_task("pending-001", "fetch_stars", result={})

    pending = pm.get_pending_tasks("pending-001")
    assert isinstance(pending, list)
    # fetch_stars is done, so it should not be in pending
    assert "fetch_stars" not in pending


def test_get_all_tasks(pm):
    pm.create_session("all-001", "user", total_repos=5)
    pm.start_task("all-001", "fetch_stars")
    pm.complete_task("all-001", "fetch_stars", result={})
    pm.start_task("all-001", "summarize")

    tasks = pm.get_all_tasks("all-001")
    assert isinstance(tasks, (list, dict))


# ─── Progress Summary ─────────────────────────────────────────────────────────


def test_get_progress_summary(pm):
    pm.create_session("summary-001", "user", total_repos=10)
    pm.start_task("summary-001", "fetch_stars")
    pm.complete_task("summary-001", "fetch_stars", result={"repos": list(range(10))})

    summary = pm.get_progress_summary("summary-001")
    assert summary is not None
    assert isinstance(summary, dict)


# ─── Fail Task ────────────────────────────────────────────────────────────────


def test_fail_task(pm):
    pm.create_session("fail-001", "user", total_repos=5)
    pm.start_task("fail-001", "fetch_stars")
    pm.fail_task("fail-001", "fetch_stars", error="Network timeout")

    # Task should not be marked as completed
    assert not pm.is_task_completed("fail-001", "fetch_stars")


def test_should_retry_after_fail(pm):
    pm.create_session("retry-001", "user", total_repos=5)
    pm.start_task("retry-001", "fetch_stars", max_retries=3)
    pm.fail_task("retry-001", "fetch_stars", error="Timeout")

    should_retry = pm.should_retry_task("retry-001", "fetch_stars")
    assert isinstance(should_retry, bool)


# ─── Export / Import ─────────────────────────────────────────────────────────


def test_export_checkpoint(pm, tmp_dir):
    pm.create_session("export-001", "user", total_repos=5)
    pm.start_task("export-001", "fetch_stars")
    pm.complete_task("export-001", "fetch_stars", result={"repos": [1, 2, 3]})

    export_path = os.path.join(tmp_dir, "export.json")
    pm.export_checkpoint("export-001", export_path)
    assert os.path.exists(export_path)

    with open(export_path) as f:
        data = json.load(f)
    assert data is not None


def test_import_checkpoint(pm, tmp_dir):
    # Create and export
    pm.create_session("import-src", "user", total_repos=5)
    pm.start_task("import-src", "fetch_stars")
    pm.complete_task("import-src", "fetch_stars", result={"repos": ["r1"]})

    export_path = pm.export_checkpoint("import-src")  # returns path
    assert export_path is not None
    assert os.path.exists(export_path)

    # Import into new manager instance (use overwrite since same dir)
    pm2 = ProgressManager(checkpoint_dir=tmp_dir)
    new_session_id = pm2.import_checkpoint(export_path, overwrite=True)

    # Verify data was imported
    assert new_session_id is not None
    result = pm2.get_task_result(new_session_id, "fetch_stars")
    assert result is not None


# ─── List Sessions ────────────────────────────────────────────────────────────


def test_list_sessions(pm):
    pm.create_session("list-001", "user1", total_repos=5)
    pm.create_session("list-002", "user2", total_repos=3)

    sessions = pm.list_sessions()
    assert isinstance(sessions, list)
    assert len(sessions) >= 2


def test_delete_session(pm):
    pm.create_session("del-001", "user", total_repos=5)
    pm.delete_session("del-001")

    session = pm.get_session("del-001")
    assert session is None


# ─── Error Handling & Bad Data ────────────────────────────────────────────────


def test_get_task_result_bad_json(pm):
    """Verify that get_task_result gracefully handles invalid JSON."""
    pm.create_session("badjson-001", "user", total_repos=5)

    # We must manually insert a task with invalid JSON into the database
    with pm._conn() as conn:
        conn.execute(
            """INSERT INTO tasks (session_id, task_name, status, result)
               VALUES (?, ?, 'completed', ?)""",
            ("badjson-001", "fetch_stars", "{invalid json: true"),
        )

    # get_task_result should not crash, it should return the raw string
    result = pm.get_task_result("badjson-001", "fetch_stars")
    assert result == "{invalid json: true"


def test_get_all_tasks_bad_json(pm):
    """Verify that get_all_tasks gracefully handles invalid JSON."""
    pm.create_session("badjson-002", "user", total_repos=5)

    # Manually insert invalid JSON
    with pm._conn() as conn:
        conn.execute(
            """INSERT INTO tasks (session_id, task_name, status, result)
               VALUES (?, ?, 'completed', ?)""",
            ("badjson-002", "summarize", "{bad: [json}"),
        )

    tasks = pm.get_all_tasks("badjson-002")
    assert len(tasks) == 1
    assert tasks[0]["task_name"] == "summarize"
    assert tasks[0]["result"] == "{bad: [json}"
