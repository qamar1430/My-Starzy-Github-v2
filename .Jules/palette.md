## 2026-05-24 - Adding ARIA Labels to Icon-only Buttons
**Learning:** When adding micro-UX features like icon-only buttons, standard `title` attributes are insufficient for screen readers; explicit `aria-label` attributes must be provided to ensure full accessibility for visually impaired users interacting with these controls.
**Action:** Always include `aria-label` attributes on any buttons or interactable elements that do not contain visible text content, specifically targeting those constructed purely from icons (e.g., using lucide-react).
