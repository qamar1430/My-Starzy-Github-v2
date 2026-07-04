## 2024-07-04 - Shift Python Aggregation to SQLite
**Learning:** In `backend/core/progress_manager.py`, iterating over `fetchall()` for large result sets to compute sums and counts caused massive memory bloat and CPU overhead because of Python object creation.
**Action:** Replace Python-side aggregation loops over SQLite result sets with native SQL aggregates (`COUNT`, `SUM`, `GROUP BY`). This shifts computation directly to the database, significantly reducing memory bloat and execution time.
