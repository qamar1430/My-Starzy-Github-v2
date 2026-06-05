## 2026-06-05 - Dynamic ARIA labels for icon-only toggles
**Learning:** For stateful icon-only toggles (like password visibility), binding the aria-label and title attributes to the boolean state dynamically reflects the outcome of the action (e.g., 'Show password' vs 'Hide password') better than a static description.
**Action:** Always check if an icon-only button toggles a state and apply dynamic a11y labels accordingly.
