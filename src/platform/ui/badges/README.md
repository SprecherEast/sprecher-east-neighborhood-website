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

- `CertaintyBadge` and `CancelledBadge` are built from `Badge`. `DateBadge` is not a label but a calendar tile; it sits in this group with the other small marks.

## Behaviors and events

- **`Badge`** (#952) has three sizes (`size`: `sm`, the default; `xs`, tighter padding for a row shared with a label (#1118); and `md`, slightly bigger words and icon), set with the variant. A mark that must stand out among small labels, such as a state mark on the plan, uses `md`; labels stay `default`. Its test covers all three sizes and the plan's state mark; the gallery shows `md`. With `onPress` it is a button (#1417): the same look, a shadow of 3 px or less, a one-pixel lift on hover and a focus ring; `CertaintyBadge` adds "what this means" for screen readers.

- **`DateBadge`** (#1829) is an event's day as a calendar tile, the month over the day (`formatDateBadge`), drawn once for the event card and the event page. It is decoration, hidden from assistive technology: the date is always written out beside it. `size` is `sm` (beside a title, the compact card) or `lg` (over a picture); `placement` is `inline` (in the flow, on a plain tile) or `picture` (over a picture's top-left corner, on a translucent card surface with a shadow). Every size is in `em` of the badge's type size. Over a picture that size is `--picture-badge-scale` (globals.css): derived from the empty corner an event's picture leaves (`CLEAR_ZONE` in `scripts/illustrations/settings.py`, 420 of 1600) and how far the badge reaches (4.75em, with a sliver for rounding), so it never passes that corner, and never larger than its card size; the picture's box must be placed and a size container (`CardMedia` on the card, `Figure`'s `overlay` on the page). Its corners use the theme's radius (`rounded-lg`, `rounded-xl`), as the card's badge did. Its test covers the month and day, the hidden mark, both sizes, the radius, both placements and axe; its story (`DateBadge.stories.tsx`) and the gallery show it over two pictures, one wide enough for its card size and a narrower one, from one fixture (`testing/dateBadgeFixtures.tsx`); the gallery also shows it beside a title. It reads the site's time zone from the environment, so it has no examples file (the native showcase refuses that), like `DateTime`.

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
