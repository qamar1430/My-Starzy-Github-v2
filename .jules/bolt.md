## 2024-07-02 - Dexie useLiveQuery Memory Bloat
**Learning:** Using Dexie's `useLiveQuery` to eagerly load large datasets (like thousands of repositories with massive READMEs) causes significant immediate memory bloat.
**Action:** For data only required during specific user actions (like exports), fetch asynchronously inside event handlers using `db.repos.toArray()` instead of using a global eager subscription.
