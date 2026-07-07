
## 2024-05-24 - Stateful ARIA labels and Conditional Class Strings
**Learning:** When evaluating conditional string literals inside dynamic `className` attributes (e.g. `(isAr ? 'a' : 'b')`), ensure it's evaluated as a template literal string (`${lang === 'ar' ? 'a' : 'b'}`) so it properly resolves. Also, for stateful UI elements like password visibility toggles, the `aria-label` must explicitly reflect the *action* that will occur, propagating the localization context to nested/child components.
**Action:** Always check the resulting class names and pass localization variables appropriately to stateless children components to ensure dynamic ARIA labels update correctly based on state.
