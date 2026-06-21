## 2024-06-21 - Thread-Local Connections and SQL Aggregation
**Learning:** Python overhead for creating new SQLite connections on every operation and processing a large number of rows via python iterations can be huge performance bottlenecks for progress tracking.
**Action:** Use `threading.local()` to cache standard SQLite connections thread-safely to avoid setup overhead. Push heavy data aggregations (like SUMs and COUNTs) to SQLite instead of looping inside Python for large tables.
