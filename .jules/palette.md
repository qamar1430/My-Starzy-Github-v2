## 2024-05-18 - Missing ARIA Labels on Icon-only Action Buttons
**Learning:** Icon-only interactive elements (like the language toggle button in StarKBWizard and LandingPage) that lack explicit ARIA labels are invisible to screen readers, meaning users who rely on assistive technologies cannot identify the action. Setting the `title` attribute is often insufficient for comprehensive accessibility.
**Action:** When acting as Palette, consistently review and augment any naked icon buttons with `aria-label` matching their intended action.
