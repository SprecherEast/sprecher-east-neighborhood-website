---
name: 'UI kit'
type: platform-area
summary: 'shared components; raw tags banned outside.'
aliases: ['shared components']
relationships: [{ 'type': 'depends-on', 'target': 'src/platform/theme/README.md' }]
---

# UI kit

The shared components every page and business area builds with (`src/platform/ui/`), part of the Design system group of the [architecture model](../../../docs/architecture/decisions/0026-architecture-model.md) (§1.2): what they do beyond their props, and which values they share with the CSS. Not in the CMS, but the rich-text blocks an editor places are drawn with them ([Rich-text adapter](../richtext/README.md)). Props, variants and where each is used: [shared components reference](../../../docs/reference/components/README.md) (build it with `npm run docs:generate`); rules and decided choices that apply to every component: [component-set.md](../../../docs/ui/component-set.md). A change here reaches every page.

This note is the signpost. Each component, or small group of components, has its own note in a folder beside this one, with its own entry in `docs/knowledge/map.json`; the [knowledge index](../../../docs/knowledge/index.md) lists them all (made from the notes), and a change reads and edits only the note of what it touches.

## How the pieces link

- **`index.ts` exports the small primitives;** larger ones are imported by file so a client component that needs a Button does not bundle them.
- **Sizes live once:** `layoutSizes.ts` and `scrollMargin.ts` hold Tailwind classes that read CSS variables from `src/app/(frontend)/globals.css` (`--reading-width`, `--header-clearance`, `--anchor-offset`, the chart widths and the home hero's `--hero-*` values), so a number two files must agree on has one definition (#616; `layoutSizes.test.ts`, `scrollMargin.test.ts`).
- **A header's bar and its wide layout** are `HEADER_BAR` and `WIDE_QUERY` in `layoutSizes.ts`; a test holds the query to the stylesheet's `lg` (#2152). `CARD_PICTURE_SIZES`, there too, tells the browser how wide a card's picture is in a three-column `CardGrid`, so it loads a copy that fits the card; a test holds it to the same breakpoints (#2278).
- **Libraries doing real work:** Radix (dialog, popover, tabs, select, checkbox, switch, toast), `class-variance-authority` for variants, `react-hook-form` for forms, `lucide-react` for icons, `clsx` and `tailwind-merge` for `cn`.
- **Charts** and the data displays built like them have their own note: [Charts and data displays](chart/README.md). Theme tokens: [Theme](../theme/README.md).
- **`testing/` holds shared test helpers and fixtures** (axe, server rendering, handler and tabs fixtures, and `nextLinkDouble`, the stand-in for `next/link` that tests share, #1966). One fixture is also drawn outside tests: `dateBadgeFixtures.tsx`, the date badge over three pictures (full size, which it reaches from about 434px, shrunk, and too small to draw it), shared by its story and the dev gallery so neither repeats the other (#1829, #1840, #1842).
- **The showcase** (Storybook and the native showcase built from each component's examples file) has its own note: [Showcase](showcase/README.md).

## Behaviors and events

- **Motion:** `prefersReducedMotion()`, `useCountedNumber` and `useReplayProgress` skip to the end under reduced motion; `holdScrollAnchor()` stops the browser's scroll anchoring moving the page while a row expands (`motion.client.ts`, #1048, #1163).

## Shared pieces it uses

- Helpers from the [Shared kernel](../lib/README.md) (`src/platform/lib/`) (`getMediaUrl`, chart `spec` and `table`, `googleMapsEmbed`, `getURL`); `@/cssVariables` and `@/imageQualities` for images.

## Rules and the tests that protect them

- **The kit, not raw tags:** pages and business areas never use raw `a`, `button`, `input`, `select`, `textarea`, `details`, `summary` or `img`; the native element lives inside a kit component, and lint bans them elsewhere (guard rail 2; `eslint.ui-kit.config.mjs`).
- **`cn` joins class names** and lets a later Tailwind class win; it knows `bg-hatch` is a background image and that `text-fine` and `text-list-row` are sizes, so they stay beside a text colour (`cn.ts`, #662, #1002, #1163; `cn.test.ts`).
- Each component's behavior and accessibility: its `*.test.tsx` beside it.
- **A new shared component gets its own note, or its group's note:** a section in the group's folder, or a new folder beside this one with a `feature` note and its own map entry, never a paragraph here or in the component set page (guard rail 5); this note keeps only what crosses components.

## Boundaries

- **May rely on:** the [Shared kernel](../lib/README.md), [Theme](../theme/README.md) tokens and its own UI libraries (Radix, `cva`, `react-hook-form`, `lucide-react`, `clsx` and `tailwind-merge` (for `cn`), `@visx/*` under `chart/adapters/` only). Rule G7 in [0026](../../../docs/architecture/decisions/0026-architecture-model.md) §2.1.
- **Must not rely on:** any business area (lint enforces it, G3), Payload, generated types or platform services (lint enforces it, G7).

## Decisions

[0008](../../../docs/architecture/decisions/0008-compose-modules-at-the-app-level.md), [0018](../../../docs/architecture/decisions/0018-charts-behind-our-own-port.md).

## Known gaps

- Tone names differ across `Alert`, `Badge` and `Card` (#769).
