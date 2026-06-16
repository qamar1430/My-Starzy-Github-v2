## 2024-05-24 - Extracted invariant transformations from loops

**Learning:** In frontend performance patterns, Dexie `useLiveQuery` with potentially large data sets containing thousands of repos, inline string transformations like `.toLowerCase()` inside `.filter()` iterations introduces significant immediate CPU overhead.
**Action:** Always extract loop-invariant format transformations (like `.toLowerCase()`) outside of array iteration blocks (e.g., `.filter()`) to prevent redundant O(N) evaluation overhead.
