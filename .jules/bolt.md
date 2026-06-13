## 2024-06-13 - [Performance Optimization Pattern: Thread-Local SQLite Connections]
**Learning:** `backend/core/progress_manager.py` uses an embedded SQLite database. Instantiating a new `sqlite3.connect` for every database operation causes massive I/O overhead in a multi-threaded workload.
**Action:** Implement a thread-local cache (`threading.local()`) for SQLite connections to reuse connections safely within the same thread. Python's `sqlite3` context manager (`with conn:`) handles transactions correctly without closing the connection.
