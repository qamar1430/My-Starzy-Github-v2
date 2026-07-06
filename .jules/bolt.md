## 2024-07-06 - Initial Setup
**Learning:** Initial setup of bolt memory file.
**Action:** Kept for records.

## 2024-07-06 - Dexie useLiveQuery with large datasets
**Learning:** Using Dexie's `useLiveQuery` to subscribe to large datasets (like thousands of repositories with massive READMEs) causes significant immediate memory bloat.
**Action:** For data only required during specific user actions (like exports), fetch it asynchronously inside event handlers using `db.repos.toArray()` instead of using a global eager subscription.
