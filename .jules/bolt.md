## 2026-06-30 - SQLite Connection Re-instantiation Bottleneck
**Learning:** Instantiating a new SQLite connection for every small atomic task operation (start/complete) causes significant I/O overhead.
**Action:** Cache the connection instance using `threading.local()` to maintain thread-safety while reusing the connection across multiple operations.
