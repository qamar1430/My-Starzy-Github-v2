## 2024-05-18 - Init
## 2024-05-18 - Added ARIA labels to icon-only buttons
**Learning:** When using stateful icon-only toggles (like password visibility), `aria-label` and `title` attributes must be bound to the boolean state to dynamically reflect the action outcome (e.g. 'Show password' vs 'Hide password') instead of a static description, and in multi-language environments, this requires propagating localization context (like `lang` and translation helpers) down to the stateless child component.
**Action:** Always ensure nested, stateful icon components receive sufficient localization context to provide dynamic, localized ARIA labels.
