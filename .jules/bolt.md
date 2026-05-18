## 2024-05-18 - SQLite Connection Overhead
**Learning:** The `backend/core/progress_manager.py` established a new SQLite connection on every method call (`_conn()`). For pipelines or batch tasks doing many tiny granular saves/updates, this constant connection setup and teardown incurs significant I/O and latency overhead.
**Action:** Implemented a thread-local cache (`threading.local()`) for the SQLite connection inside the `ProgressManager` instance. This allows safe reuse of the connection per thread, avoiding the I/O overhead while keeping operations thread-safe in WAL mode.
