## 2024-05-24 - Dexie useLiveQuery Memory Optimization
**Learning:** Eagerly fetching large datasets (like `db.repos.toArray()`) globally with Dexie's `useLiveQuery` causes significant memory bloat. This is particularly problematic in components like `ExportTab` where the data isn't needed until a user action (e.g., clicking "Export").
**Action:** Always fetch large datasets asynchronously and on-demand inside event handlers instead of subscribing to them eagerly with `useLiveQuery` unless the component needs real-time rendering of the full dataset.
