## 2024-04-18 - SQLite Bottleneck in ProgressManager
**Learning:** `backend/core/progress_manager.py` establishes a new SQLite connection on every method call (`self._conn()`). Since SQLite in WAL mode already supports efficient concurrent reads and serialized writes, and we use a thread-local proxy or single-thread orchestration, connection setup overhead is unnecessary and causes I/O bottleneck during batched tasks.
**Action:** Implementing a connection pool or thread-local cache for `ProgressManager` to reuse connections instead of recreating them for every task execution.
