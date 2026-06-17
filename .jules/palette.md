## 2025-02-23 - Dynamic ARIA Labels on Toggle Buttons
**Learning:** Stateful icon-only buttons (like password visibility toggles) require dynamic `aria-label` and `title` attributes that reflect the *action* of the current state ("Show password" vs "Hide password") rather than a static description.
**Action:** When implementing icon toggles, always bind accessibility attributes to the state variable to ensure screen readers provide accurate context based on the current UI state.
