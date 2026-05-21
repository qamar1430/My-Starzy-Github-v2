## 2024-05-21 - Icon-Only Button Accessibility Pattern
**Learning:** Found multiple instances of icon-only buttons (Globe, Trash2, Eye/EyeOff) across components that rely purely on `title` attributes or visual context. Screen reader users need explicit `aria-label` attributes for these critical interaction points.
**Action:** Always verify icon-only buttons have dynamic or static `aria-label`s, especially in multilingual apps where screen readers might not parse visual icons accurately.
