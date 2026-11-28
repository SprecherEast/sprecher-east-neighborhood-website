# Components: forms and feedback

Part of the [reusable components and content quality guideline](components-and-content.md), split by topic (#1590); the other rules are in the entry.

## Form Components

All forms must use the UI kit's primitives — never raw HTML `<input>`, `<label>`, or `<button>` elements:

- **Field**: `src/platform/ui/Field.client.tsx` — the label, required mark, hint and error around one control (`Field.Input`, `Field.TextArea`, `Field.Select`, `Field.Checkbox`), which it gives its id, `aria-describedby` and `aria-invalid`
- **Form**: `src/platform/ui/Form.client.tsx` — react-hook-form with a Zod schema, the fields grid and the fixed success or error message; for forms that submit data. A plain search box can use a `<form>` with `Field`
- **Button**: `src/platform/ui/Button.tsx` — CVA variants (`primary`, `secondary`, `ghost`, etc.)

For feedback messages (errors, success), use `Alert` from `src/platform/ui/Alert.tsx`, which carries the tone's tokens, icon and ARIA live region (errors interrupt; the rest wait their turn; `live={false}` for a message that is part of the page's content). Never hand-write the box or use hardcoded Tailwind colour classes:

```tsx
// Error: announced at once (role="alert")
<Alert tone="error">Something went wrong. Please try again.</Alert>

// Success: announced politely (role="status")
<Alert tone="success">Thanks, your message was sent.</Alert>
```

## Form UX

- **Clear stale feedback on input change**: After a form submission shows an error or success message, dismiss it as soon as the user edits any field. Stale messages mislead users into thinking their new input is invalid.
- **Client-side hooks in persistent layouts must re-sync on navigation**: If a client hook (like auth state) is used in a layout component that persists across route changes, it must re-fetch when the route changes — not just on initial mount. Use `pathname` as a dependency.
