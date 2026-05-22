## YYYY-MM-DD - [Title]
**Learning:** [insight]
**Action:** [action]

## 2025-02-23 - Lazy Loading DB Records for Exports
**Learning:** Using `useLiveQuery` to eagerly load a large Dexie database into state (e.g. `db.repos.toArray()`) for an inactive UI tab causes immediate memory bloat.
**Action:** Always fetch large datasets asynchronously inside event handlers for on-demand actions (like exporting) instead of maintaining eager subscriptions.
