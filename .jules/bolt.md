## 2024-05-18 - Extracted invariant formatting out of filter loops
**Learning:** Found a loop in `ResultsPage.js` where loop-invariant `.toLowerCase()` transformations were executed repeatedly per item. Also learned that fixing unrelated cascaded render issues in React is sometimes necessary to let lint checks pass before optimization PRs.
**Action:** Extract format transformations outside loops whenever the inputs to formatters are invariant during array iterations to prevent redundant O(N) evaluation overhead.
