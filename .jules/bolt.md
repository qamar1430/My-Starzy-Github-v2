## 2024-06-12 - IndexedDB Eager Subscription Memory Bloat
**Learning:** Using Dexie's `useLiveQuery` to eagerly subscribe to large collections (like thousands of repositories) in UI components that don't need real-time rendering (like an Export tab) causes massive immediate memory bloat on load, blocking the main thread.
**Action:** When data is only needed for user-initiated actions (like downloading a file), always fetch it asynchronously inside the event handler (e.g. `await db.repos.toArray()`) rather than subscribing to the entire table globally.
