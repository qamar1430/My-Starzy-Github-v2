## 2024-05-18 - Avoid loading large Dexie datasets in global scope
**Learning:** We use Dexie's `useLiveQuery` to eagerly load datasets with `db.repos.toArray()`. When doing this in an Export tab, it globally subscribes to the whole DB, triggering re-evaluation and memory bloat on every DB change.
**Action:** When a dataset is only needed synchronously on an explicit user action (like clicking 'Export'), fetch the data asynchronously inside the event handler instead of using `useLiveQuery`.
