## 2024-05-18 - Prevent Memory Bloat with Dexie useLiveQuery
**Learning:** Using `useLiveQuery` to eagerly fetch thousands of records (e.g., thousands of repositories) causes significant immediate memory bloat in frontend applications.
**Action:** For large data only required during specific user actions (like exports), fetch asynchronously inside event handlers using `db.collection.toArray()` instead of using a global eager subscription.
