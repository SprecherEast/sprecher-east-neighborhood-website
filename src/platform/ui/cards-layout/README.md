---
name: 'Cards and layout'
type: feature
summary: 'cards, sections, text styles, empty state and plain layout parts.'
aliases: ['card', 'section', 'layout']
relationships: []
---

# Cards and layout

The plain building blocks of a page. Props, variants and where each is used: [cards](../../../../docs/reference/components/cards.md), [display](../../../../docs/reference/components/display.md), [sections and page headers](../../../../docs/reference/components/sections.md) and [layout and page structure](../../../../docs/reference/components/layout.md). Build the reference with `npm run docs:generate`.

## How the pieces link

- `CardGrid` places `Card`s; `DetailLayout`'s `aside` holds a page's related links ([article pages](../article-pages/README.md)); sizes and the CSS values they share: [UI kit](../README.md).

## Behaviors and events

- A `Card` with a link opens it through `AppLink`, so the tap shows the page-move progress bar ([page behaviors](../page-behaviors/README.md), #1966).
- `CardGrid` is one column on phones, two from `sm`, then `columns` from `lg`, and a list by default so screen readers announce how many cards there are (`CardGrid.tsx`).

## Shared pieces it uses

- `cva` variants and theme tokens; `JsonLd` is the one place a JSON-LD script is written.

## Rules and the tests that protect them

- **Card looks (#426).** The owner kept today's looks (2026-10-26, Claude Code session): the `elevated`, `outline`, `muted`, `tinted` and `accent` variants and the compact `padding: sm` (`p-4`). The card rules in [`ui-ux-design.md`](../../../../docs/guidelines/ui-ux-design.md#card-design) now say so.

## Boundaries

- It imports only from `src/platform/` and no business area (decision 0008); the kit-wide rules are in the [UI kit](../README.md).

## Decisions

- [0008](../../../../docs/architecture/decisions/0008-compose-modules-at-the-app-level.md); the shared rules every component follows: [component set](../../../../docs/ui/component-set.md).

## Known gaps

- None known.
