## 2024-05-24 - Missing ARIA labels and focus rings on icon-only buttons
**Learning:** Icon-only buttons (like password toggles, delete buttons, and language switchers) often lack `aria-label`s and visible focus states, rendering them inaccessible to screen readers and keyboard users.
**Action:** Always add `aria-label` describing the action, and ensure `focus-visible:ring-2 focus-visible:outline-none` classes are applied so keyboard navigation has clear visual feedback.
