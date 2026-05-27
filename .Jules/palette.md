## 2024-05-27 - Dynamic ARIA Labels for Stateful Icons
**Learning:** For stateful icon-only toggles (like password visibility), binding the `aria-label` and `title` to the boolean state reflects the outcome of the action dynamically (e.g., "Show password" vs "Hide password"), which is crucial for accessibility.
**Action:** Always verify that stateful interactive elements have accessible names that dynamically reflect their next state or outcome, not just a static description.
