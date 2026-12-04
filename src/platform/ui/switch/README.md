---
name: 'Switch'
type: feature
summary: 'the on-or-off switch and its field.'
aliases: ['switch', 'toggle']
relationships: []
---

# Switch

The `Switch` (a setting that takes effect at once) and `Field.Switch` (a choice saved with a form). Props: [switches](../../../../docs/reference/components/switches.md). The other fields: [form fields](../form-fields/README.md). Build the reference with `npm run docs:generate`.

## How the pieces link

- `Field.Switch` is the same switch inside a `Field`; the 44 px tap area is the shared `TOUCH_TARGET` class in `touchTarget.ts`, also on `Field.Checkbox`.

## Behaviors and events

- **`Switch`** (#1529) is an on or off switch with its label beside it, for a setting that takes effect at once, such as the light and dark choice of the developer site's header. It is Radix's switch (`@radix-ui/react-switch`) on a native button with the `switch` role, so Space and Enter turn it and a screen reader hears "on" or "off" with the label as its name; pressing the label works too. `hideLabel` keeps the label for screen readers only. The track is 44 px wide and 24 px tall; the shared `TOUCH_TARGET` class (`touchTarget.ts`, also on the checkbox) gives it a 44 x 44 px tap area, centred, which a browser measures in `e2e/touchTargets.spec.ts` (the checkbox stands for both, as no page uses the switch yet); the thumb is 20 px, and both come from theme tokens (the same border, fill and focus ring as the checkbox, every pair above 3:1 in both modes); the thumb slides the other way in a right-to-left page, and neither moves under reduced motion. It is controlled (`checked`, `onCheckedChange`) or left to itself (`defaultChecked`), and `name` and `value` take part in a form. `size="compact"` is a 28 x 16 px track with a 12 px thumb 2 px in, sliding 12 px, a faint foreground track and pale thumb when off and a 0.38 opacity when disabled, still with the 44 px tap area, for a dense panel; `colour` (any CSS colour) is the track while on, with a white thumb (`bg-on-image`) outlined by a thin scrim ring (45%, so it reaches 3:1 against even a light track, checked for every map colour in `palette.contrast.test.ts`), for a switch that stands for a colour drawn elsewhere, such as a line on the system map; without either the switch is exactly as before. `Field.Switch` is the same switch inside a `Field`, for a choice saved with a form: the field supplies the label, hint and error and lays out inline. Its test covers the name, both states, click, label, Space, Enter, a held value, disabled, the hidden label, the form value, the shared tap-area class and axe; the gallery shows each, compact and coloured included.

## Shared pieces it uses

- Radix's switch (`@radix-ui/react-switch`) and the theme's border, fill and focus-ring tokens.

## Rules and the tests that protect them

- **`Switch` is a native switch button, not a styled box:** Radix's switch role gives Space, Enter and the announced on or off state, its label (visible, or `hideLabel` for screen readers only) names it and takes the press too, and the 44 px tap area (`TOUCH_TARGET` in `touchTarget.ts`, shared with `Field.Checkbox` and measured in a browser by `e2e/touchTargets.spec.ts`), the thumb's reversed slide in a right-to-left page and the stilled motion under reduced motion are classes the test pins; `Field.Switch` is the same switch under a `Field` (`Switch.client.tsx`, `FieldSwitch.client.tsx`, #1529; `Switch.client.test.tsx`).

## Boundaries

- It imports only from `src/platform/` and no module (decision 0008); the kit-wide rules are in the [UI kit](../README.md).

## Decisions

- [0008](../../../../docs/architecture/decisions/0008-compose-modules-at-the-app-level.md); the shared rules every component follows: [component set](../../../../docs/ui/component-set.md).

## Known gaps

- None known.
