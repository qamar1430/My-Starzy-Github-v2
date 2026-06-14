## 2024-06-14 - Thread-local cache for SQLite Connections
**Learning:** The SQLite connection creation was a performance bottleneck in `backend/core/progress_manager.py`. Opening a new connection for every DB operation is computationally expensive.
**Action:** Used `threading.local()` to cache the connection per thread, avoiding repetitive connection setup and significantly reducing latency for rapid database operations.
