## 2024-07-08 - SQLite Native Aggregation
**Learning:** Python-side aggregation loops over SQLite result sets (`fetchall()`) cause memory bloat and execution delays.
**Action:** Replace `SELECT *` loops with native SQL aggregates (`COUNT`, `SUM`, `GROUP BY`) to dramatically reduce memory bloat and execution time by shifting computation directly to the database.
