## 2024-05-24 - Dexie useLiveQuery Memory Bloat
**Learning:** Eagerly subscribing to large Dexie datasets with useLiveQuery (e.g., db.repos.toArray()) causes immediate and severe memory bloat when not necessary for the view. Data only required during specific actions (like exports) should be fetched asynchronously on demand.
**Action:** Fetch data asynchronously inside event handlers (e.g., await db.repos.toArray()) rather than eager subscription when dealing with potentially large datasets.
