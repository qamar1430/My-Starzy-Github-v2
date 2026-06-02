## 2024-06-02 - SQLite connection caching
**Learning:** The `ProgressManager` created a new SQLite connection for every database operation (which involves repeatedly setting WAL mode, synchronous=NORMAL, etc.), leading to significant overhead. This bottleneck caused a high delay during frequent task completions.
**Action:** Used `threading.local()` to cache the connection per thread. This avoided the I/O overhead of repeated connections without sacrificing thread safety or rewriting transactions, significantly improving DB interaction performance.
