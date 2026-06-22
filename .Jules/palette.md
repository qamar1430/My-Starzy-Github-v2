## 2026-06-22 - Dynamic ARIA labels for stateful buttons
**Learning:** Stateful icon-only toggle buttons (like password visibility) require dynamic `aria-label` and `title` attributes that reflect the action outcome (e.g., 'Show token' vs 'Hide token') based on the current state to provide proper context to screen readers and tooltips.
**Action:** Always bind both `aria-label` and `title` attributes to the component state for stateful icon-only toggles.
