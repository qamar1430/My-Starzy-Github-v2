## 2025-01-20 - Dexie useLiveQuery Memory Bloat
**Learning:** Using Dexie's `useLiveQuery` with large datasets (e.g., thousands of repositories with massive READMEs) causes significant immediate memory bloat due to eager subscriptions holding all data in memory continuously.
**Action:** For data only required during specific user actions (like exports), fetch asynchronously inside event handlers using `db.repos.toArray()` instead of using a global eager subscription.
