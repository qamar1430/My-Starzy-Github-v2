"""
Progress Manager — SQLite-backed checkpoint system with WAL mode.

Every agent task saves its result to SQLite before moving on.
If the pipeline is interrupted, it resumes from the last checkpoint.

Improvements over v1:
  - WAL mode for better concurrent write performance
  - resume_session(): detect interrupted sessions and auto-resume
  - export_checkpoint() / import_checkpoint(): JSON export/import
  - get_progress_summary(): rich progress with ETA and per-agent stats
  - cleanup_old_sessions(): auto-delete sessions older than N days
  - Task retry tracking: count retries per task
  - Atomic writes: all DB operations wrapped in transactions

Schema:
  sessions  — one row per analysis run
  tasks     — one row per agent task (with JSON result blob)
"""
from __future__ import annotations
import json
import logging
import sqlite3
import time
from dataclasses import dataclass, field
from datetime import datetime, timezone, timedelta
from enum import Enum
from pathlib import Path
from typing import Any, Optional

logger = logging.getLogger(__name__)


class SessionStatus(str, Enum):
    PENDING = "pending"
    RUNNING = "running"
    COMPLETED = "completed"
    FAILED = "failed"
    PARTIAL = "partial"
    INTERRUPTED = "interrupted"


class TaskStatus(str, Enum):
    PENDING = "pending"
    RUNNING = "running"
    COMPLETED = "completed"
    FAILED = "failed"
    SKIPPED = "skipped"


@dataclass
class Session:
    session_id: str
    github_username: str
    status: SessionStatus = SessionStatus.PENDING
    total_repos: int = 0
    processed_repos: int = 0
    started_at: str = field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    completed_at: Optional[str] = None
    error: Optional[str] = None

    @property
    def progress_pct(self) -> float:
        if self.total_repos == 0:
            return 0.0
        return round((self.processed_repos / self.total_repos) * 100, 1)

    def to_dict(self) -> dict:
        return {
            "session_id": self.session_id,
            "github_username": self.github_username,
            "status": self.status.value,
            "total_repos": self.total_repos,
            "processed_repos": self.processed_repos,
            "progress_pct": self.progress_pct,
            "started_at": self.started_at,
            "completed_at": self.completed_at,
            "error": self.error,
        }


class ProgressManager:
    """
    SQLite-backed progress manager with WAL mode.
    Saves every task result as a checkpoint — safe to interrupt and resume.
    """

    def __init__(self, checkpoint_dir: str = "data/checkpoints"):
        self.checkpoint_dir = Path(checkpoint_dir)
        self.checkpoint_dir.mkdir(parents=True, exist_ok=True)
        self.db_path = self.checkpoint_dir / "progress.db"
        self._init_db()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(str(self.db_path), timeout=30)
        conn.execute("PRAGMA journal_mode=WAL")   # Better concurrent writes
        conn.execute("PRAGMA synchronous=NORMAL") # Faster writes, still safe
        conn.execute("PRAGMA foreign_keys=ON")
        conn.row_factory = sqlite3.Row
        return conn

    def _init_db(self) -> None:
        with self._connect() as conn:
            conn.executescript("""
                CREATE TABLE IF NOT EXISTS sessions (
                    session_id TEXT PRIMARY KEY,
                    github_username TEXT NOT NULL,
                    status TEXT NOT NULL DEFAULT 'pending',
                    total_repos INTEGER DEFAULT 0,
                    processed_repos INTEGER DEFAULT 0,
                    started_at TEXT NOT NULL,
                    completed_at TEXT,
                    error TEXT
                );

                CREATE TABLE IF NOT EXISTS tasks (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    session_id TEXT NOT NULL REFERENCES sessions(session_id),
                    task_id TEXT NOT NULL,
                    task_type TEXT NOT NULL DEFAULT 'unknown',
                    status TEXT NOT NULL DEFAULT 'pending',
                    result_json TEXT,
                    error TEXT,
                    started_at TEXT,
                    completed_at TEXT,
                    retry_count INTEGER DEFAULT 0,
                    duration_ms REAL DEFAULT 0,
                    UNIQUE(session_id, task_id)
                );

                CREATE INDEX IF NOT EXISTS idx_tasks_session ON tasks(session_id);
                CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(session_id, status);
                CREATE INDEX IF NOT EXISTS idx_tasks_type ON tasks(session_id, task_type);
            """)
        logger.debug(f"Progress DB initialized at {self.db_path}")

    # ─────────────────────────────────────────────────────────────────────────
    # Session Management
    # ─────────────────────────────────────────────────────────────────────────

    def create_session(self, session_id: str, github_username: str) -> Session:
        session = Session(session_id=session_id, github_username=github_username)
        with self._connect() as conn:
            conn.execute(
                "INSERT OR IGNORE INTO sessions (session_id, github_username, status, started_at) VALUES (?,?,?,?)",
                (session_id, github_username, session.status.value, session.started_at),
            )
        logger.info(f"📋 Session created: {session_id} for @{github_username}")
        return session

    def get_session(self, session_id: str) -> Optional[Session]:
        with self._connect() as conn:
            row = conn.execute("SELECT * FROM sessions WHERE session_id=?", (session_id,)).fetchone()
        if not row:
            return None
        return Session(
            session_id=row["session_id"],
            github_username=row["github_username"],
            status=SessionStatus(row["status"]),
            total_repos=row["total_repos"],
            processed_repos=row["processed_repos"],
            started_at=row["started_at"],
            completed_at=row["completed_at"],
            error=row["error"],
        )

    def update_session(self, session_id: str, **kwargs) -> None:
        if not kwargs:
            return
        cols = ", ".join(f"{k}=?" for k in kwargs)
        vals = list(kwargs.values()) + [session_id]
        with self._connect() as conn:
            conn.execute(f"UPDATE sessions SET {cols} WHERE session_id=?", vals)

    def complete_session(self, session_id: str) -> None:
        self.update_session(
            session_id,
            status=SessionStatus.COMPLETED.value,
            completed_at=datetime.now(timezone.utc).isoformat(),
        )
        logger.info(f"✅ Session completed: {session_id}")

    def fail_session(self, session_id: str, error: str) -> None:
        self.update_session(
            session_id,
            status=SessionStatus.FAILED.value,
            error=error[:1000],
            completed_at=datetime.now(timezone.utc).isoformat(),
        )
        logger.error(f"❌ Session failed: {session_id} — {error[:100]}")

    def mark_session_interrupted(self, session_id: str) -> None:
        """Mark session as interrupted (can be resumed later)."""
        self.update_session(session_id, status=SessionStatus.INTERRUPTED.value)

    # ─────────────────────────────────────────────────────────────────────────
    # Task Management
    # ─────────────────────────────────────────────────────────────────────────

    def start_task(self, session_id: str, task_id: str, task_type: str = "unknown") -> None:
        now = datetime.now(timezone.utc).isoformat()
        with self._connect() as conn:
            conn.execute(
                """INSERT INTO tasks (session_id, task_id, task_type, status, started_at)
                   VALUES (?,?,?,?,?)
                   ON CONFLICT(session_id, task_id) DO UPDATE SET
                     status=excluded.status, started_at=excluded.started_at,
                     retry_count=retry_count+1""",
                (session_id, task_id, task_type, TaskStatus.RUNNING.value, now),
            )

    def save_task_result(
        self,
        session_id: str,
        task_id: str,
        result: Any,
        task_type: str = "unknown",
        duration_ms: float = 0.0,
    ) -> None:
        """💾 Save task result as checkpoint. This is the core of the resume system."""
        now = datetime.now(timezone.utc).isoformat()
        result_json = json.dumps(result, ensure_ascii=False, default=str)
        with self._connect() as conn:
            conn.execute(
                """INSERT INTO tasks (session_id, task_id, task_type, status, result_json, completed_at, duration_ms)
                   VALUES (?,?,?,?,?,?,?)
                   ON CONFLICT(session_id, task_id) DO UPDATE SET
                     status=excluded.status, result_json=excluded.result_json,
                     completed_at=excluded.completed_at, duration_ms=excluded.duration_ms,
                     task_type=excluded.task_type""",
                (session_id, task_id, task_type, TaskStatus.COMPLETED.value, result_json, now, duration_ms),
            )
        logger.debug(f"💾 Checkpoint saved: {task_id} ({len(result_json)} bytes)")

    def fail_task(self, session_id: str, task_id: str, error: str) -> None:
        now = datetime.now(timezone.utc).isoformat()
        with self._connect() as conn:
            conn.execute(
                """INSERT INTO tasks (session_id, task_id, task_type, status, error, completed_at)
                   VALUES (?,?,'unknown',?,?,?)
                   ON CONFLICT(session_id, task_id) DO UPDATE SET
                     status=excluded.status, error=excluded.error, completed_at=excluded.completed_at""",
                (session_id, task_id, TaskStatus.FAILED.value, error[:1000], now),
            )

    def is_task_done(self, session_id: str, task_id: str) -> bool:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT status FROM tasks WHERE session_id=? AND task_id=?",
                (session_id, task_id),
            ).fetchone()
        return row is not None and row["status"] == TaskStatus.COMPLETED.value

    def get_task_result(self, session_id: str, task_id: str) -> Optional[Any]:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT result_json FROM tasks WHERE session_id=? AND task_id=? AND status=?",
                (session_id, task_id, TaskStatus.COMPLETED.value),
            ).fetchone()
        if not row or not row["result_json"]:
            return None
        return json.loads(row["result_json"])

    def get_pending_tasks(self, session_id: str, task_ids: list[str]) -> set[str]:
        if not task_ids:
            return set()
        placeholders = ",".join("?" * len(task_ids))
        with self._connect() as conn:
            rows = conn.execute(
                f"SELECT task_id FROM tasks WHERE session_id=? AND task_id IN ({placeholders}) AND status=?",
                [session_id, *task_ids, TaskStatus.COMPLETED.value],
            ).fetchall()
        done = {row["task_id"] for row in rows}
        return set(task_ids) - done

    def get_all_results(self, session_id: str, task_type: str) -> dict[str, Any]:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT task_id, result_json FROM tasks WHERE session_id=? AND task_type=? AND status=?",
                (session_id, task_type, TaskStatus.COMPLETED.value),
            ).fetchall()
        return {row["task_id"]: json.loads(row["result_json"]) for row in rows if row["result_json"]}

    # ─────────────────────────────────────────────────────────────────────────
    # Resume System — NEW in v2
    # ─────────────────────────────────────────────────────────────────────────

    def find_resumable_session(self, github_username: str) -> Optional[str]:
        """
        Find the most recent interrupted/partial session for a user.
        Returns session_id if found, None otherwise.
        """
        with self._connect() as conn:
            row = conn.execute(
                """SELECT session_id FROM sessions
                   WHERE github_username=? AND status IN ('running','interrupted','partial')
                   ORDER BY started_at DESC LIMIT 1""",
                (github_username,),
            ).fetchone()
        if row:
            logger.info(f"🔄 Found resumable session: {row['session_id']} for @{github_username}")
            return row["session_id"]
        return None

    def get_completed_task_ids(self, session_id: str) -> set[str]:
        """Get all completed task IDs for a session (for resume logic)."""
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT task_id FROM tasks WHERE session_id=? AND status=?",
                (session_id, TaskStatus.COMPLETED.value),
            ).fetchall()
        return {row["task_id"] for row in rows}

    # ─────────────────────────────────────────────────────────────────────────
    # Progress Summary — NEW in v2
    # ─────────────────────────────────────────────────────────────────────────

    def get_progress_summary(self, session_id: str) -> dict:
        """
        Rich progress summary with ETA, speed, and per-agent stats.
        """
        session = self.get_session(session_id)
        if not session:
            return {}

        with self._connect() as conn:
            tasks = conn.execute(
                "SELECT task_type, status, COUNT(*) as count, AVG(duration_ms) as avg_ms FROM tasks WHERE session_id=? GROUP BY task_type, status",
                (session_id,),
            ).fetchall()

        by_type: dict[str, dict] = {}
        total_done = 0
        total_failed = 0
        total_running = 0

        for row in tasks:
            t = row["task_type"]
            if t not in by_type:
                by_type[t] = {"completed": 0, "failed": 0, "running": 0, "avg_ms": 0}
            if row["status"] == "completed":
                by_type[t]["completed"] += row["count"]
                by_type[t]["avg_ms"] = round(row["avg_ms"] or 0, 1)
                total_done += row["count"]
            elif row["status"] == "failed":
                by_type[t]["failed"] += row["count"]
                total_failed += row["count"]
            elif row["status"] == "running":
                by_type[t]["running"] += row["count"]
                total_running += row["count"]

        # ETA calculation
        eta_seconds = None
        if session.total_repos > 0 and session.processed_repos > 0:
            started = datetime.fromisoformat(session.started_at.replace("Z", "+00:00"))
            elapsed = (datetime.now(timezone.utc) - started).total_seconds()
            rate = session.processed_repos / max(elapsed, 1)
            remaining = session.total_repos - session.processed_repos
            eta_seconds = int(remaining / rate) if rate > 0 else None

        return {
            **session.to_dict(),
            "tasks_completed": total_done,
            "tasks_failed": total_failed,
            "tasks_running": total_running,
            "by_agent": by_type,
            "eta_seconds": eta_seconds,
            "is_resumable": session.status in (SessionStatus.INTERRUPTED, SessionStatus.PARTIAL, SessionStatus.RUNNING),
        }

    # ─────────────────────────────────────────────────────────────────────────
    # Export / Import — NEW in v2
    # ─────────────────────────────────────────────────────────────────────────

    def export_checkpoint(self, session_id: str) -> dict:
        """Export full session state as JSON (for backup or transfer)."""
        session = self.get_session(session_id)
        if not session:
            raise ValueError(f"Session {session_id} not found")

        with self._connect() as conn:
            tasks = conn.execute(
                "SELECT * FROM tasks WHERE session_id=?", (session_id,)
            ).fetchall()

        return {
            "export_version": "2.0",
            "exported_at": datetime.now(timezone.utc).isoformat(),
            "session": session.to_dict(),
            "tasks": [dict(row) for row in tasks],
        }

    def import_checkpoint(self, data: dict) -> str:
        """Import a previously exported checkpoint. Returns session_id."""
        session_data = data["session"]
        session_id = session_data["session_id"]

        with self._connect() as conn:
            conn.execute(
                """INSERT OR REPLACE INTO sessions
                   (session_id, github_username, status, total_repos, processed_repos, started_at, completed_at, error)
                   VALUES (?,?,?,?,?,?,?,?)""",
                (session_id, session_data["github_username"], session_data["status"],
                 session_data["total_repos"], session_data["processed_repos"],
                 session_data["started_at"], session_data.get("completed_at"),
                 session_data.get("error")),
            )
            for task in data.get("tasks", []):
                conn.execute(
                    """INSERT OR REPLACE INTO tasks
                       (session_id, task_id, task_type, status, result_json, error, started_at, completed_at, retry_count, duration_ms)
                       VALUES (?,?,?,?,?,?,?,?,?,?)""",
                    (session_id, task["task_id"], task["task_type"], task["status"],
                     task.get("result_json"), task.get("error"), task.get("started_at"),
                     task.get("completed_at"), task.get("retry_count", 0), task.get("duration_ms", 0)),
                )

        logger.info(f"📥 Imported checkpoint for session {session_id}")
        return session_id

    # ─────────────────────────────────────────────────────────────────────────
    # Maintenance — NEW in v2
    # ─────────────────────────────────────────────────────────────────────────

    def cleanup_old_sessions(self, days: int = 7) -> int:
        """Delete sessions older than N days. Returns count deleted."""
        cutoff = (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()
        with self._connect() as conn:
            # Delete tasks first (foreign key)
            conn.execute(
                "DELETE FROM tasks WHERE session_id IN (SELECT session_id FROM sessions WHERE started_at < ?)",
                (cutoff,),
            )
            result = conn.execute(
                "DELETE FROM sessions WHERE started_at < ?", (cutoff,)
            )
            deleted = result.rowcount
        if deleted:
            logger.info(f"🧹 Cleaned up {deleted} old sessions (>{days} days)")
        return deleted

    def get_stats(self, session_id: str) -> dict:
        """Get detailed statistics for a session."""
        return self.get_progress_summary(session_id)

    def list_sessions(self, limit: int = 50) -> list[dict]:
        """List recent sessions."""
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT * FROM sessions ORDER BY started_at DESC LIMIT ?", (limit,)
            ).fetchall()
        return [dict(row) for row in rows]
