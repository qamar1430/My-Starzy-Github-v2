## 2024-06-18 - Extract loop-invariant transformations
**Learning:** The `toLowerCase()` method is a loop-invariant transformation in this codebase's filtering logic. When searching through potentially thousands of `.filter()` elements, evaluating `searchInput.toLowerCase()` or `search.toLowerCase()` repeatedly causes redundant `O(N)` evaluations and memory allocation overhead.
**Action:** Always extract invariant format transformations (like `.toLowerCase()`) outside of array iteration blocks to prevent unnecessary overhead, especially for search functionalities.
