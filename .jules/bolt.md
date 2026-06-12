## 2026-06-12 - Extracting loop invariants

**Learning:** This repo has a `filter` function in a UI file evaluating `.toLowerCase()` inside an O(N) loop when parsing the `searchInput`. In React arrays where state frequently re-renders on keyboard input, performing this operation iteratively degrades search performance substantially.

**Action:** Always extract loop-invariant format transformations (like `.toLowerCase()`) outside of array iteration blocks (e.g., `.filter()`) to prevent redundant O(N) evaluation overhead when handling large application state or datasets.
