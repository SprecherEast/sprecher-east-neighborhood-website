---
name: 'Disclosure'
type: feature
summary: 'the open-and-close box, its looks and its scrolling.'
aliases: ['accordion', 'details']
relationships: []
---

# Disclosure

The one `<details>` box of the kit and how a reader opening it is scrolled into view. Props, variants and where each is used: [display](../../../../docs/reference/components/display.md). Build the reference with `npm run docs:generate`.

## How the pieces link

- `NavMenu`'s stacked layout is a `Disclosure` in its `nav` look ([dialogs and menus](../dialogs/README.md)), and a breakdown chart's "See the smaller pieces" is its `link` look ([charts](../chart/README.md)).

## Behaviors and events

- **A `Disclosure` a reader opens is scrolled into view** just far enough to show its end with a small gap; a box taller than the screen stops with its summary under the sticky header (and the "On this page" bar), so the top wins; closing never scrolls; a box can name a `revealAnchor` that must not go above the header; a box with another `Disclosure` right under it keeps room to show that one's summary (`reveal.client.ts`, `revealShift.ts`, `Disclosure.tsx`, #1152, #1154, #1178; `revealShift.test.ts`, `reveal.client.test.ts`, `Disclosure.anchor.test.tsx`).
- **A chevron turns only for its own box,** so boxes can nest (`Disclosure.test.tsx`, #967); a `listRow` expands over 500 ms (`Disclosure.expand.test.tsx`, #1163).
- The FAQ accordion moved to the shared `Disclosure` once `OnThisPage` needed the same `<details>` row (#610), which also has a bare `link` look for "See the smaller pieces" in a breakdown chart (#866) and a compact `row` look with no box of its own, for the closed rows under a whole-bill tab, which sit in one `Card` split by `divide-y` lines (#1111, #1118), and a `listRow` look for a row inside a list, such as the breakdown row inside the whole bill's receipt (it expands and folds over 500 ms, `disclosure-expand`, #1170), a `nav` look for a row of the mobile menu, styled like its links with its links indented under it (#1254), and an `onOpening` callback called from the summary's click while the box is still closed (#1163, #1165). Its chevron turns only for its own box (a selector on the box's own summary, never `group-open:`, which fires for any open box around it, #967), so boxes nest, as on the Plan page. A box a reader opens is scrolled into view by the component itself, the same on every page: its end shows, or its summary row when it is taller than the screen; no page or module adds scrolling of its own (#1152); a box can name an anchor, an element such as its card's heading that stays under the sticky header when it opens, and a box that opens by itself scrolls the same way (#1178). Boxes meant to be read as one group are placed as siblings, one directly under the other, so an opened one also shows the next one's summary row (#1154).

## Shared pieces it uses

- `scrollMargin.ts` for the header clearance ([UI kit](../README.md)); `holdScrollAnchor()` in `motion.client.ts`.

## Rules and the tests that protect them

- Scrolling and the turning chevron are pinned by `revealShift.test.ts`, `reveal.client.test.ts`, `Disclosure.anchor.test.tsx`, `Disclosure.test.tsx` and `Disclosure.expand.test.tsx`.

## Boundaries

- It imports only from `src/platform/` and no business area (decision 0008); the kit-wide rules are in the [UI kit](../README.md).

## Decisions

- [0008](../../../../docs/architecture/decisions/0008-compose-modules-at-the-app-level.md); the shared rules every component follows: [component set](../../../../docs/ui/component-set.md).

## Known gaps

- None known.
