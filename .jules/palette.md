## 2025-06-23 - ARIA Labels for Dynamic Localized State

**Learning:** When using dynamic state toggles (like "Show/Hide password") in components with i18n, the `PasswordInput` components initially did not receive the localization string context (`lang`), preventing accessible screen reader strings for dynamically toggling ARIA labels.

**Action:** Pass localization context (e.g., `lang` string or similar helpers) down to generic form inputs to ensure stateful accessibility labels (like `aria-label`) properly reflect the user's localized actions, even on icon-only buttons.
