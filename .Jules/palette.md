## 2024-10-24 - Accessibility for localized dynamic inputs
**Learning:** When creating multi-lingual React components with state-driven title/label text (like password visibility toggles), standard `t()` translation helpers require the current language state (`lang`) to be explicitly propagated down to child components, otherwise they default to fallback languages or fail.
**Action:** Always verify that `lang` or equivalent context is passed to custom input components (`PasswordInput`) so dynamic `aria-label`s reflect the correct localized state.
