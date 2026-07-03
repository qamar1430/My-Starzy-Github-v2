## 2024-07-03 - SQLite Aggregation Pushdown
**Learning:** Replacing Python-side aggregation (like loops over `fetchall()`) with SQLite native aggregates (`COUNT`, `SUM`, `GROUP BY`) significantly reduces memory bloat and execution time by avoiding object instantiations and row transfers.
**Action:** Always prefer pushing data aggregation to the database using SQL whenever large result sets are involved instead of doing it application-side.
