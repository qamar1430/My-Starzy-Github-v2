## 2024-07-07 - Avoid eager useLiveQuery for large dataset exports
**Learning:** Using Dexie's `useLiveQuery` with large datasets (e.g., thousands of repositories with massive READMEs) causes significant immediate memory bloat, especially if the data is only required during specific user actions (like exports).
**Action:** For data only required on demand, fetch asynchronously inside event handlers using `await db.repos.toArray()` instead of using a global eager subscription.
