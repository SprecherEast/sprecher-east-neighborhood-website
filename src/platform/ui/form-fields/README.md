---
name: 'Form fields'
type: feature
summary: 'fields, form, money input, shared control box.'
aliases: ['field', 'form', 'input']
relationships: []
---

# Form fields

How a `Field` and its one control work, and the `Form` they sit in. Props, variants and where each is used: [form fields](../../../../docs/reference/components/form-fields.md). The switch has its own note: [Switch](../switch/README.md). Build the reference with `npm run docs:generate`.

## How the pieces link

- **Forms:** a `Field` hands its one control its id, `aria-describedby` and `aria-invalid` through one context, and a control outside a `Field` throws (`fieldContext.ts`); `Field.Money` writes the whole-dollar rule in [Shared kernel](../../lib/README.md) (`FieldMoney.client.tsx`).

## Behaviors and events

- **`Field` controls.** A field holds exactly one control, a part of `Field` like `CardBody` is a part of `Card`: `Field.Input`, `Field.Money` (a whole-dollar box that groups digits with commas as the reader types and keeps a number's size when its first digit is replaced, #1035, #1172), `Field.TextArea`, `Field.Select` and `Field.Checkbox` and `Field.Switch` (the field switches to `layout: inline`; `layout: bar` puts the label above, then the control and an `action` button (a compact Estimate or Search button) on one line, the control taking the room the button leaves, with the hint and error under both, #1087; `actionPlacement: inside` puts the action inside the box at its trailing end, with one border and one focus ring around both, an equal 6 px inset above, below and at the end, and the border taking the accent while the action is not disabled, #1110). The frame passes the control its `id`, `aria-describedby` and `aria-invalid`, so no control repeats that wiring. Each control works with a controlled value or react-hook-form's `register`. In the coverage table, `Field · email` means a field holding `Field.Input type="email"`.

## Shared pieces it uses

- `controlVariants.ts` is the one box every text-like control draws (`Field.Input`, `Field.TextArea` and the trigger of `Field.Select`); the whole-dollar rule `Field.Money` writes is in [Shared kernel](../../lib/README.md).

## Rules and the tests that protect them

- Each field's behavior and accessibility: its test beside it (`Field.client.test.tsx`, `FieldMoney.client.test.tsx`, `Form.client.test.tsx`).

## Boundaries

- It imports only from `src/platform/` and no business area (decision 0008); the kit-wide rules are in the [UI kit](../README.md).

## Decisions

- [0008](../../../../docs/architecture/decisions/0008-compose-modules-at-the-app-level.md); the shared rules every component follows: [component set](../../../../docs/ui/component-set.md).

## Known gaps

- None known.
