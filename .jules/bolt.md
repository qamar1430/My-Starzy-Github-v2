
## 2026-05-24 - Thread-local SQLite Connection Caching
**Learning:** SQLite connections in the `ProgressManager` were being re-opened for every I/O operation (e.g. `start_task`, `complete_task`), which caused significant latency given the high frequency of checkpoint updates. Because SQLite context managers (`with conn:`) manage transactions without implicitly closing connections, connection reuse is fully supported.
**Action:** Use `threading.local()` to cache `sqlite3.Connection` instances per thread to dramatically reduce I/O overhead while remaining thread-safe.
