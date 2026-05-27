## 2025-05-27 - Frontend performance optimization on export and database tabs
**Learning:** Eagerly fetching massive amounts of data in a global subscription (e.g. `useLiveQuery(() => db.repos.toArray(), [])`) can cause huge memory overhead, especially when large fields like READMEs are present. Also, redundant calculations within filter conditions can be an O(N) performance bottleneck.
**Action:** Always fetch data asynchronously within user actions (e.g., button clicks) rather than on component load, when possible. Ensure loop invariants are hoisted out of tight loops.
