## 2026-06-23 - Thread-local SQLite Connection Caching
**Learning:** `backend/core/progress_manager.py` was establishing a new SQLite connection for every operation (`_conn()`), which is highly inefficient for repeated operations in tight loops (e.g., tracking task progress) due to disk I/O and file locks.
**Action:** Use a thread-local cache (`threading.local()`) for SQLite connections to reuse connections safely across threads, significantly reducing overhead (from ~0.87s to ~0.27s in benchmarks) without breaking the `with conn:` context manager paradigm.
