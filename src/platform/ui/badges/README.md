---
name: 'Badges'
type: feature
summary: 'badge sizes, press behavior, certainty and cancelled marks.'
aliases: ['badge']
relationships: []
---

# Badges

The small labels of the kit. Props, variants and where each is used: [badges](../../../../docs/reference/components/badges.md). Build the reference with `npm run docs:generate`. In the showcase, the first `Badge` example sets every variant and size (`Badge.examples.tsx`).

## How the pieces link

- `CertaintyBadge` and `CancelledBadge` are built from `Badge`. `DateBadge` is not a label but a calendar tile; it sits in this group with the other small marks.

## Behaviors and events

- **`Badge`** (#952) has three sizes (`size`: `sm`, the default; `xs`, tighter padding for a row shared with a label (#1118); and `md`, slightly bigger words and icon), set with the variant. A mark that must stand out among small labels, such as a state mark on the plan, uses `md`; labels stay `default`. Its test covers all three sizes and the plan's state mark; the gallery shows `md`. With `onPress` it is a button (#1417): the same look, a shadow of 3 px or less, a one-pixel lift on hover and a focus ring; `CertaintyBadge` adds "what this means" for screen readers.

- **`DateBadge`** (#1829) is an event's day as a calendar tile, the month over the day (`formatDateBadge`), drawn once for the event card and the event page. It is decoration, hidden from assistive technology: the date is always written out beside it. `size` is `sm` (beside a title, the compact card) or `lg` (over a picture); `placement` is `inline` (in the flow, on a plain tile) or `picture` (over a picture's top-left corner, on a translucent card surface with a shadow). Every size is in `em` of the badge's type size. Both sizes are the same 3.5em tile; `lg` only has a larger day. Over a picture that size is `--picture-badge-scale` (globals.css): the badge reaches 4em from the corner (0.5em inset and the tile) plus a shadow of 4 px or less (`shadow-sm`; the 4 px in `--picture-badge-scale` follows it), and all of it stays inside `--picture-badge-reach`, 17.5% of the picture's width, just under the smallest empty corner any event drawing in use leaves (17.8%, measured 2026-12-11, #1840; raised from 16% in #1842), never larger than 1.125rem (from a picture about 434px wide); the picture's box must be placed and a size container (`CardMedia` on the card, `Figure`'s `overlay` on the page). Its month stays at the site's smallest label size (`text-xs`, 12px) whatever the tile's size, so below 20rem of picture the tile is too small to hold it and the badge is not drawn there (`@max-xs:hidden`); the date is written beside it anyway. Its corners use the theme's radius (`rounded-lg`, `rounded-xl`), as the card's badge did. Its test covers the month and day, the hidden mark, both sizes, the radius, both placements, the month's size, the 20rem hide and axe; the browser test (`e2e/eventDateBadge.spec.ts`) checks the corner at phone, tablet and desktop widths, that the reach stays under that smallest corner and that the badge reaches its full size where there is room; its story (`DateBadge.stories.tsx`) and the gallery show it over three pictures, one wide enough for its full size, a narrower one where it shrinks and one under 20rem where it is not drawn, from one fixture (`testing/dateBadgeFixtures.tsx`); the gallery also shows it beside a title. It reads the site's time zone from the environment, so it has no examples file (the native showcase refuses that), like `DateTime`.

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
