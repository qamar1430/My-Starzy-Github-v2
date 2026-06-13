## 2024-06-13 - Added aria-labels to stateful and icon-only buttons
**Learning:** Found several buttons across the StarKB applet lacking proper `aria-label` properties, including dynamic stateful buttons like the password visibility toggle and the destructive "Remove provider" action.
**Action:** Always add dynamic `aria-label` attributes to toggle buttons that reflect the outcome of an action (e.g., 'Show/Hide password'), and static `aria-label`s to icon-only destructive actions so screen readers provide adequate context.
