## 2024-05-18 - Optimized Javascript Array Filter & Thread-Local DB Connections
**Learning:** Inside `frontend/src/pages/ResultsPage.js`, searching called `toLowerCase()` on a loop-invariant value inside an array iteration, causing an O(N) evaluation overhead on every keystroke. SQLite connection instantiation inside Python was doing expensive file I/O continuously.
**Action:** Extract format transformations like `.toLowerCase()` outside array iteration blocks. Use `threading.local()` cache for SQLite connections to reuse them across method calls and reduce I/O overhead.
