---
name: 'Badges'
type: feature
summary: 'badge sizes, press behavior, certainty and cancelled marks.'
aliases: ['badge']
relationships: []
---

# Badges

The small labels of the kit. Props, variants and where each is used: [badges](../../../../docs/reference/components/badges.md). Build the reference with `npm run docs:generate`.

## How the pieces link

- `CertaintyBadge` and `CancelledBadge` are built from `Badge`.

## Behaviors and events

- **`Badge`** (#952) has three sizes (`size`: `sm`, the default; `xs`, tighter padding for a row shared with a label (#1118); and `md`, slightly bigger words and icon), set with the variant. A mark that must stand out among small labels, such as a state mark on the plan, uses `md`; labels stay `default`. Its test covers all three sizes and the plan's state mark; the gallery shows `md`. With `onPress` it is a button (#1417): the same look, a shadow of 3 px or less, a one-pixel lift on hover and a focus ring; `CertaintyBadge` adds "what this means" for screen readers.

## Shared pieces it uses

- `cva` variants and the theme's tone tokens.

## Rules and the tests that protect them

- Each badge's behavior and accessibility: its `*.test.tsx` beside it (`Badge.test.tsx`).

## Boundaries

- It imports only from `src/platform/` and no business area (decision 0008); the kit-wide rules are in the [UI kit](../README.md).

## Decisions

- [0008](../../../../docs/architecture/decisions/0008-compose-modules-at-the-app-level.md); the shared rules every component follows: [component set](../../../../docs/ui/component-set.md).

## Known gaps

- Tone names differ across the kit's tone variants: see the known gaps in the [UI kit](../README.md).
