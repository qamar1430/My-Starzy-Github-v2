
## 2026-06-03 - Stateful ARIA Labels for Toggles
**Learning:** Discovered that static ARIA labels on stateful toggles (like password visibility) can confuse screen readers.
**Action:** Always bind the `aria-label` and `title` attributes to the boolean state of the toggle to dynamically reflect the outcome of the action (e.g., 'Show password' vs 'Hide password').
