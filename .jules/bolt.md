
## 2026-06-19 - Avoid Eager Dexie useLiveQuery For Large Datasets
**Learning:** When using Dexie's `useLiveQuery` with large datasets (e.g., thousands of repositories with massive READMEs), it can cause significant immediate memory bloat. For data only required during specific user actions (like exports), it creates unnecessary constant overhead.
**Action:** For on-demand actions (like exporting or downloading), fetch data asynchronously inside event handlers using `await db.collection.toArray()` instead of using a global eager subscription.
