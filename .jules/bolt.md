## 2025-05-28 - Dexie useLiveQuery Memory Bloat
**Learning:** Using `useLiveQuery(() => db.repos.toArray())` eagerly on large Dexie collections immediately pulls thousands of large records (including full README text) into React state, causing severe memory bloat and blocking the main thread.
**Action:** When working with large client-side datasets required only for explicit user actions (e.g., Export functionality), fetch data asynchronously inside event handlers rather than subscribing globally with `useLiveQuery`.
