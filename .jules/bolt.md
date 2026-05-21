## 2024-05-18 - Loop-Invariant Extraction in Large Datasets
**Learning:** Discovered O(N) evaluation overhead inside array iteration methods (`.filter()`) in `StarKBApp.tsx` and `ResultsPage.js` because `toLowerCase()` was being redundantly executed on search strings for each element. This degrades performance significantly with thousands of repository items.
**Action:** Always extract loop-invariant format transformations outside of iteration blocks.
