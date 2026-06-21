"""
Progress Manager — SQLite-backed checkpoint system for the analysis pipeline.

Features:
  - WAL mode for fast concurrent writes
  - Per-task granular saves (before moving to next task)
  - Auto-resume from last checkpoint
  - Export / import checkpoints as JSON
  - Detailed progress summary with ETA
  - Automatic cleanup of old sessions
  - Task retry tracking
"""

import sqlite3
import json
import time
import logging
import os
import shutil
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

logger = logging.getLogger(__name__)

# ─── Schema ──────────────────────────────────────────────────────────────────

_DDL = """
PRAGMA journal_mode=WAL;
PRAGMA synchronous=NORMAL;
PRAGMA foreign_keys=ON;

CREATE TABLE IF NOT EXISTS sessions (
    session_id   TEXT PRIMARY KEY,
    github_username TEXT NOT NULL,
    status       TEXT NOT NULL DEFAULT 'running',   -- running | completed | failed | paused
    created_at   REAL NOT NULL,
    updated_at   REAL NOT NULL,
    total_repos  INTEGER DEFAULT 0,
    metadata     TEXT DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS tasks (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id   TEXT NOT NULL REFERENCES sessions(session_id) ON DELETE CASCADE,
    task_name    TEXT NOT NULL,
    status       TEXT NOT NULL DEFAULT 'pending',   -- pending | running | completed | failed | skipped
    result       TEXT,                              -- JSON-encoded result
    error        TEXT,
    started_at   REAL,
    completed_at REAL,
    retry_count  INTEGER DEFAULT 0,
    max_retries  INTEGER DEFAULT 3,
    UNIQUE(session_id, task_name)
);

CREATE INDEX IF NOT EXISTS idx_tasks_session ON tasks(session_id);
CREATE INDEX IF NOT EXISTS idx_tasks_status  ON tasks(session_id, status);
"""


class ProgressManager:
    """
    Manages pipeline checkpoints using SQLite with WAL mode.

    Usage:
        pm = ProgressManager("data/checkpoints")
        session_id = pm.create_session("torvalds", total_repos=500)

        # Before each task:
        pm.start_task(session_id, "summarize_repo_123")

        # After each task completes — saves before moving on:
        pm.complete_task(session_id, "summarize_repo_123", result={"summary": "..."})

        # Resume after interruption:
        pending = pm.get_pending_tasks(session_id)
    """

    def __init__(self, checkpoint_dir: str = "data/checkpoints"):
        import threading

        self._local = threading.local()
        self.checkpoint_dir = Path(checkpoint_dir)
        self.checkpoint_dir.mkdir(parents=True, exist_ok=True)
        self.db_path = self.checkpoint_dir / "progress.db"
        self._init_db()

    # ─── DB Init ─────────────────────────────────────────────────────────────

    def _init_db(self):
        """Initialize database with WAL mode and schema."""
        with self._conn() as conn:
            conn.executescript(_DDL)
        logger.info(f"ProgressManager initialized — DB: {self.db_path}")

    def _conn(self) -> sqlite3.Connection:
        """Return a WAL-mode connection with row_factory."""
        if not hasattr(self._local, "conn"):
            conn = sqlite3.connect(str(self.db_path), timeout=30)
            conn.row_factory = sqlite3.Row
            conn.execute("PRAGMA journal_mode=WAL")
            conn.execute("PRAGMA synchronous=NORMAL")
            conn.execute("PRAGMA foreign_keys=ON")
            self._local.conn = conn
        return self._local.conn

    # ─── Session Management ───────────────────────────────────────────────────

    def create_session(
        self,
        session_id: str,
        github_username: str,
        total_repos: int = 0,
        metadata: Optional[Dict] = None,
    ) -> str:
        """Create a new analysis session. Returns session_id."""
        now = time.time()
        with self._conn() as conn:
            conn.execute(
                """INSERT OR REPLACE INTO sessions
                   (session_id, github_username, status, created_at, updated_at, total_repos, metadata)
                   VALUES (?, ?, 'running', ?, ?, ?, ?)""",
                (
                    session_id,
                    github_username,
                    now,
                    now,
                    total_repos,
                    json.dumps(metadata or {}),
                ),
            )
        logger.info(
            f"Session created: {session_id} for @{github_username} ({total_repos} repos)"
        )
        return session_id

    def get_session(self, session_id: str) -> Optional[Dict]:
        """Get session info. Returns None if not found."""
        with self._conn() as conn:
            row = conn.execute(
                "SELECT * FROM sessions WHERE session_id = ?", (session_id,)
            ).fetchone()
        if not row:
            return None
        d = dict(row)
        d["metadata"] = json.loads(d.get("metadata") or "{}")
        return d

    def update_session_status(
        self, session_id: str, status: str, metadata: Optional[Dict] = None
    ):
        """Update session status (running/completed/failed/paused)."""
        now = time.time()
        with self._conn() as conn:
            if metadata is not None:
                conn.execute(
                    "UPDATE sessions SET status=?, updated_at=?, metadata=? WHERE session_id=?",
                    (status, now, json.dumps(metadata), session_id),
                )
            else:
                conn.execute(
                    "UPDATE sessions SET status=?, updated_at=? WHERE session_id=?",
                    (status, now, session_id),
                )

    def list_sessions(self, limit: int = 50) -> List[Dict]:
        """List all sessions ordered by most recent."""
        with self._conn() as conn:
            rows = conn.execute(
                "SELECT * FROM sessions ORDER BY updated_at DESC LIMIT ?", (limit,)
            ).fetchall()
        result = []
        for row in rows:
            d = dict(row)
            d["metadata"] = json.loads(d.get("metadata") or "{}")
            result.append(d)
        return result

    def delete_session(self, session_id: str):
        """Delete a session and all its tasks (CASCADE)."""
        with self._conn() as conn:
            conn.execute("DELETE FROM sessions WHERE session_id = ?", (session_id,))
        logger.info(f"Session deleted: {session_id}")

    # ─── Task Management ──────────────────────────────────────────────────────

    def start_task(self, session_id: str, task_name: str, max_retries: int = 3):
        """
        Mark a task as 'running'. Call this BEFORE executing the task.
        Creates the task row if it doesn't exist yet.
        """
        now = time.time()
        with self._conn() as conn:
            # Upsert: insert if new, update if retrying
            existing = conn.execute(
                "SELECT id, retry_count FROM tasks WHERE session_id=? AND task_name=?",
                (session_id, task_name),
            ).fetchone()
            if existing:
                conn.execute(
                    "UPDATE tasks SET status='running', started_at=?, error=NULL WHERE session_id=? AND task_name=?",
                    (now, session_id, task_name),
                )
            else:
                conn.execute(
                    """INSERT INTO tasks (session_id, task_name, status, started_at, max_retries)
                       VALUES (?, ?, 'running', ?, ?)""",
                    (session_id, task_name, now, max_retries),
                )
            # Update session timestamp
            conn.execute(
                "UPDATE sessions SET updated_at=? WHERE session_id=?", (now, session_id)
            )

    def complete_task(self, session_id: str, task_name: str, result: Any = None):
        """
        Save task result and mark as 'completed'.
        Called AFTER task finishes — BEFORE moving to next task.
        This is the core checkpoint save.
        """
        now = time.time()
        result_json = json.dumps(result) if result is not None else None
        with self._conn() as conn:
            conn.execute(
                """UPDATE tasks
                   SET status='completed', result=?, completed_at=?, error=NULL
                   WHERE session_id=? AND task_name=?""",
                (result_json, now, session_id, task_name),
            )
            conn.execute(
                "UPDATE sessions SET updated_at=? WHERE session_id=?", (now, session_id)
            )
        logger.debug(f"✅ Task saved: {task_name} [{session_id[:8]}]")

    def fail_task(
        self, session_id: str, task_name: str, error: str, increment_retry: bool = True
    ):
        """Mark a task as failed with error message. Increments retry counter."""
        now = time.time()
        with self._conn() as conn:
            if increment_retry:
                conn.execute(
                    """UPDATE tasks
                       SET status='failed', error=?, completed_at=?, retry_count=retry_count+1
                       WHERE session_id=? AND task_name=?""",
                    (error, now, session_id, task_name),
                )
            else:
                conn.execute(
                    """UPDATE tasks
                       SET status='failed', error=?, completed_at=?
                       WHERE session_id=? AND task_name=?""",
                    (error, now, session_id, task_name),
                )
            conn.execute(
                "UPDATE sessions SET updated_at=? WHERE session_id=?", (now, session_id)
            )
        logger.warning(f"❌ Task failed: {task_name} — {error[:100]}")

    def skip_task(self, session_id: str, task_name: str, reason: str = ""):
        """Mark a task as skipped (e.g. already completed in previous run)."""
        now = time.time()
        with self._conn() as conn:
            conn.execute(
                """INSERT OR REPLACE INTO tasks (session_id, task_name, status, completed_at, error)
                   VALUES (?, ?, 'skipped', ?, ?)""",
                (session_id, task_name, now, reason),
            )

    def get_task_result(self, session_id: str, task_name: str) -> Optional[Any]:
        """Get the saved result for a completed task. Returns None if not found."""
        with self._conn() as conn:
            row = conn.execute(
                "SELECT result FROM tasks WHERE session_id=? AND task_name=? AND status='completed'",
                (session_id, task_name),
            ).fetchone()
        if not row or not row["result"]:
            return None
        return json.loads(row["result"])

    def is_task_completed(self, session_id: str, task_name: str) -> bool:
        """Check if a task was already completed (for resume logic)."""
        with self._conn() as conn:
            row = conn.execute(
                "SELECT 1 FROM tasks WHERE session_id=? AND task_name=? AND status='completed'",
                (session_id, task_name),
            ).fetchone()
        return row is not None

    def get_task_retry_count(self, session_id: str, task_name: str) -> int:
        """Get how many times a task has been retried."""
        with self._conn() as conn:
            row = conn.execute(
                "SELECT retry_count FROM tasks WHERE session_id=? AND task_name=?",
                (session_id, task_name),
            ).fetchone()
        return row["retry_count"] if row else 0

    def should_retry_task(self, session_id: str, task_name: str) -> bool:
        """Return True if a failed task has retries remaining."""
        with self._conn() as conn:
            row = conn.execute(
                "SELECT retry_count, max_retries FROM tasks WHERE session_id=? AND task_name=? AND status='failed'",
                (session_id, task_name),
            ).fetchone()
        if not row:
            return False
        return row["retry_count"] < row["max_retries"]

    def get_pending_tasks(self, session_id: str) -> List[str]:
        """
        Return task names that are pending or failed-with-retries-remaining.
        Used for resume logic.
        """
        with self._conn() as conn:
            rows = conn.execute(
                """SELECT task_name FROM tasks
                   WHERE session_id=? AND (
                       status='pending' OR status='running' OR
                       (status='failed' AND retry_count < max_retries)
                   )""",
                (session_id,),
            ).fetchall()
        return [r["task_name"] for r in rows]

    def get_all_tasks(self, session_id: str) -> List[Dict]:
        """Get all tasks for a session with full details."""
        with self._conn() as conn:
            rows = conn.execute(
                "SELECT * FROM tasks WHERE session_id=? ORDER BY id",
                (session_id,),
            ).fetchall()
        result = []
        for row in rows:
            d = dict(row)
            if d.get("result"):
                try:
                    d["result"] = json.loads(d["result"])
                except Exception:
                    pass
            result.append(d)
        return result

    # ─── Resume Session ───────────────────────────────────────────────────────

    def resume_session(self, session_id: str) -> Dict:
        """
        Prepare a session for resumption after interruption.

        Returns a dict with:
          - session: session metadata
          - completed_tasks: {task_name: result} for already-done tasks
          - pending_tasks: list of task names still to do
          - stats: progress summary
        """
        session = self.get_session(session_id)
        if not session:
            raise ValueError(f"Session not found: {session_id}")

        # Reset any 'running' tasks back to 'pending' (they were interrupted)
        with self._conn() as conn:
            conn.execute(
                "UPDATE tasks SET status='pending', started_at=NULL WHERE session_id=? AND status='running'",
                (session_id,),
            )
            conn.execute(
                "UPDATE sessions SET status='running', updated_at=? WHERE session_id=?",
                (time.time(), session_id),
            )

        # Collect completed results
        completed_tasks = {}
        with self._conn() as conn:
            rows = conn.execute(
                "SELECT task_name, result FROM tasks WHERE session_id=? AND status='completed'",
                (session_id,),
            ).fetchall()
        for row in rows:
            if row["result"]:
                try:
                    completed_tasks[row["task_name"]] = json.loads(row["result"])
                except Exception:
                    completed_tasks[row["task_name"]] = row["result"]

        pending = self.get_pending_tasks(session_id)
        stats = self.get_progress_summary(session_id)

        logger.info(
            f"Resuming session {session_id[:8]}: "
            f"{len(completed_tasks)} done, {len(pending)} pending"
        )

        return {
            "session": session,
            "completed_tasks": completed_tasks,
            "pending_tasks": pending,
            "stats": stats,
        }

    # ─── Progress Summary ─────────────────────────────────────────────────────

    def get_progress_summary(self, session_id: str) -> Dict:
        """
        Return detailed progress stats including ETA.

        Returns:
          total, completed, failed, pending, running, skipped,
          percent_complete, elapsed_seconds, eta_seconds,
          avg_task_duration_seconds, tasks_per_minute
        """
        with self._conn() as conn:
            rows = conn.execute(
                """
                SELECT
                    status,
                    COUNT(*) as count,
                    SUM(CASE WHEN status = 'completed' AND started_at IS NOT NULL AND completed_at IS NOT NULL
                             THEN completed_at - started_at ELSE 0 END) as total_duration
                FROM tasks
                WHERE session_id=?
                GROUP BY status
                """,
                (session_id,),
            ).fetchall()
            session = conn.execute(
                "SELECT created_at, total_repos FROM sessions WHERE session_id=?",
                (session_id,),
            ).fetchone()

        counts = {"pending": 0, "running": 0, "completed": 0, "failed": 0, "skipped": 0}
        total_duration = 0.0

        for row in rows:
            status = row["status"]
            counts[status] = row["count"]
            if row["total_duration"]:
                total_duration += row["total_duration"]

        total = sum(counts.values())
        done = counts["completed"] + counts["skipped"]
        percent = round((done / total * 100) if total > 0 else 0, 1)

        elapsed = time.time() - (session["created_at"] if session else time.time())

        avg_duration = (
            (total_duration / counts["completed"]) if counts["completed"] > 0 else 0
        )
        tasks_per_min = (done / elapsed * 60) if elapsed > 0 and done > 0 else 0
        remaining = counts["pending"] + counts["running"]
        eta = (
            (remaining / tasks_per_min * 60)
            if tasks_per_min > 0 and remaining > 0
            else None
        )

        return {
            "total": total,
            "completed": counts["completed"],
            "failed": counts["failed"],
            "pending": counts["pending"],
            "running": counts["running"],
            "skipped": counts["skipped"],
            "percent_complete": percent,
            "elapsed_seconds": round(elapsed, 1),
            "eta_seconds": round(eta, 1) if eta else None,
            "avg_task_duration_seconds": round(avg_duration, 2),
            "tasks_per_minute": round(tasks_per_min, 2),
            "total_repos": session["total_repos"] if session else 0,
        }

    # ─── Export / Import ──────────────────────────────────────────────────────

    def export_checkpoint(
        self, session_id: str, output_path: Optional[str] = None
    ) -> str:
        """
        Export a session and all its tasks to a JSON file.
        Returns the path to the exported file.
        """
        session = self.get_session(session_id)
        if not session:
            raise ValueError(f"Session not found: {session_id}")

        tasks = self.get_all_tasks(session_id)
        stats = self.get_progress_summary(session_id)

        export_data = {
            "export_version": "1.0",
            "exported_at": datetime.utcnow().isoformat(),
            "session": session,
            "tasks": tasks,
            "stats": stats,
        }

        if output_path is None:
            export_dir = self.checkpoint_dir / "exports"
            export_dir.mkdir(exist_ok=True)
            ts = datetime.utcnow().strftime("%Y%m%d_%H%M%S")
            output_path = str(export_dir / f"{session_id[:8]}_{ts}.json")

        with open(output_path, "w", encoding="utf-8") as f:
            json.dump(export_data, f, indent=2, default=str)

        logger.info(f"Checkpoint exported: {output_path}")
        return output_path

    def import_checkpoint(self, import_path: str, overwrite: bool = False) -> str:
        """
        Import a session from a JSON checkpoint file.
        Returns the session_id of the imported session.
        """
        with open(import_path, "r", encoding="utf-8") as f:
            data = json.load(f)

        session = data["session"]
        tasks = data.get("tasks", [])
        session_id = session["session_id"]

        # Check if session already exists
        existing = self.get_session(session_id)
        if existing and not overwrite:
            raise ValueError(
                f"Session {session_id} already exists. Use overwrite=True to replace."
            )
        if existing:
            self.delete_session(session_id)

        # Re-create session
        with self._conn() as conn:
            conn.execute(
                """INSERT INTO sessions
                   (session_id, github_username, status, created_at, updated_at, total_repos, metadata)
                   VALUES (?, ?, ?, ?, ?, ?, ?)""",
                (
                    session["session_id"],
                    session["github_username"],
                    session.get("status", "completed"),
                    session.get("created_at", time.time()),
                    session.get("updated_at", time.time()),
                    session.get("total_repos", 0),
                    json.dumps(session.get("metadata", {})),
                ),
            )
            # Re-create tasks
            for task in tasks:
                result = task.get("result")
                if isinstance(result, (dict, list)):
                    result = json.dumps(result)
                conn.execute(
                    """INSERT OR REPLACE INTO tasks
                       (session_id, task_name, status, result, error,
                        started_at, completed_at, retry_count, max_retries)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    (
                        session_id,
                        task["task_name"],
                        task.get("status", "completed"),
                        result,
                        task.get("error"),
                        task.get("started_at"),
                        task.get("completed_at"),
                        task.get("retry_count", 0),
                        task.get("max_retries", 3),
                    ),
                )

        logger.info(f"Checkpoint imported: {session_id} ({len(tasks)} tasks)")
        return session_id

    # ─── Cleanup ──────────────────────────────────────────────────────────────

    def cleanup_old_sessions(
        self,
        max_age_days: int = 30,
        keep_completed: bool = True,
        dry_run: bool = False,
    ) -> List[str]:
        """
        Delete sessions older than max_age_days.

        Args:
            max_age_days: Sessions older than this are deleted.
            keep_completed: If True, keep completed sessions regardless of age.
            dry_run: If True, return what would be deleted without deleting.

        Returns:
            List of deleted session_ids.
        """
        cutoff = time.time() - (max_age_days * 86400)
        with self._conn() as conn:
            if keep_completed:
                rows = conn.execute(
                    "SELECT session_id FROM sessions WHERE updated_at < ? AND status != 'completed'",
                    (cutoff,),
                ).fetchall()
            else:
                rows = conn.execute(
                    "SELECT session_id FROM sessions WHERE updated_at < ?",
                    (cutoff,),
                ).fetchall()

        to_delete = [r["session_id"] for r in rows]

        if not dry_run:
            for sid in to_delete:
                self.delete_session(sid)
            if to_delete:
                logger.info(f"Cleaned up {len(to_delete)} old sessions")

        return to_delete

    def vacuum(self):
        """Run VACUUM to reclaim disk space after deletions."""
        with self._conn() as conn:
            conn.execute("VACUUM")
        logger.info("Database vacuumed")

    # ─── Convenience ─────────────────────────────────────────────────────────

    def get_completed_results(self, session_id: str) -> Dict[str, Any]:
        """
        Return all completed task results as {task_name: result}.
        Useful for reconstructing pipeline state on resume.
        """
        with self._conn() as conn:
            rows = conn.execute(
                "SELECT task_name, result FROM tasks WHERE session_id=? AND status='completed'",
                (session_id,),
            ).fetchall()
        results = {}
        for row in rows:
            if row["result"]:
                try:
                    results[row["task_name"]] = json.loads(row["result"])
                except Exception:
                    results[row["task_name"]] = row["result"]
        return results

    def find_resumable_session(self, github_username: str) -> Optional[str]:
        """
        Find the most recent non-completed session for a username.
        Returns session_id or None.
        """
        with self._conn() as conn:
            row = conn.execute(
                """SELECT session_id FROM sessions
                   WHERE github_username=? AND status IN ('running', 'paused', 'failed')
                   ORDER BY updated_at DESC LIMIT 1""",
                (github_username,),
            ).fetchone()
        return row["session_id"] if row else None

    def __repr__(self) -> str:
        return f"ProgressManager(db={self.db_path})"
