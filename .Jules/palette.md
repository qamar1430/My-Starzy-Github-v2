## 2024-10-24 - Missing ARIA labels in stateful toggle buttons
**Learning:** Stateful icon-only toggles (like password visibility and provider removal) often miss dynamic ARIA labels.
**Action:** When implementing icon-only buttons, especially those that toggle state, ensure the `aria-label` and `title` are bound to the state variable to accurately reflect the action outcome.
