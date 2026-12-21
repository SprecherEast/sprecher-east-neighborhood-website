---
name: 'Article pages'
type: feature
summary: 'post and event page header, meta bar, featured image, breadcrumbs, related links.'
aliases: ['article', 'meta bar', 'page header', 'related links']
relationships: []
---

# Article pages

The parts of a post's or an event's page. Props, variants and where each is used: [display](../../../../docs/reference/components/display.md), [sections and page headers](../../../../docs/reference/components/sections.md) and [navigation and page tools](../../../../docs/reference/components/navigation.md). Build the reference with `npm run docs:generate`.

## How the pieces link

- **Article pages:** a post's or event's page heads with a plain `PageHeader` band (optionally over a title photo, `BandBackdrop`, #1024), a `MetaBar` and a whole, uncropped `FeaturedImage` placed by `ArticlePage` (`PageHeader.tsx`, `MetaBar.tsx`, `FeaturedImage.tsx`, `ArticlePage.tsx`, #1013, #1055).

## Behaviors and events

- **`FeaturedImage`** (#1013, #1023) is the picture of a post or an event, under the metadata bar: the whole picture at its own proportions, never cropped, loading early at high fetch priority (it is the first image seen: `Figure`'s `firstScreen`, #2036), with its credit under it. It is the shared `Figure` (size `half-then-third`, `zoom={false}`): full width above the text on a phone, floated right from `md` at half the column, and a third from `lg`, with the text wrapping beside it; it has no Enlarge button and opens no dialog (#1055). With no picture it draws nothing and leaves no gap. Its `overlay` (`ArticlePage`'s `imageOverlay`, #1829) is drawn over the picture's top-left corner: an event page passes its `DateBadge`, as on its card; a post passes nothing. `ArticlePage` draws it in one box with the content, which contains the float so what follows a short article clears the picture; the article's `RichText` takes `besideFloat`; `ArticlePage`'s `lead` is what opens the article ahead of the picture (a row of cards, which can't sit beside it). Its `preview` slot is where the page mounts the editor's live-preview listener in draft mode (#1864); the layout renders it as given and has no draft flag. The page header above is the `PageHeader` `band` (a themed surface, optionally over a faded photo, `BandBackdrop`; never the page's own picture). Its test checks the three sizes, the float, the early load, the high fetch priority, the missing Enlarge button, the empty case and axe; the gallery shows it beside text.
- **Title band and breadcrumb spacing** (#1279): on a post or an event the title has the same space above it (under the site header) as below it in the `PageHeader` `band`, one `--band-gap` (1.5rem) read by its top and bottom padding; the article layout adds no top space; and the `Breadcrumbs` row has the same small space above and below (`my-3`) with links that keep their tap size. The test `PageHeader.test.tsx` checks the one gap, `Breadcrumbs.test.tsx` and `ArticlePage.test.tsx` the row, and `e2e/titleSpacing.spec.ts` measures both at six widths.
- **`MetaBar`** (#1002, #1055) is the metadata of a post or an event, the industry's byline or meta bar: one thin line of small text at the top of the article's column, above the text, with a hairline between the items. The labels are small, uppercase and muted, in the theme's finest text size (`text-fine`, the `type-fine` token). A post shows its author and its published date, nothing else; an event shows when (date and time) and where (the venue or address, with its format). Directly under the text, across the whole column, runs one straight groove line: two hairlines, a dark one (`input`) and the theme's accent. There is no box, tab or pill, and the line is the same at every width. It is one decorative element, hidden from assistive technology, with no measuring and no inline SVG; the metadata is a description list of real text. `align` sets where the text sits. `start` (the default, an event's) groups the items at the left with values in `text-xs`: from `md` one row aligned on their text baseline, below `md` a two-column list, labels in one column and values in the other, both starting at the left edge; a place too long for one line is cut with an ellipsis, capped at 20rem, and it gives up width first, so the date and time stay on one line. `end` (a post's) puts the labels and values in `text-fine` and keeps one row at every width, ending on the column's right edge: the author, a value too long for the row, is cut with an ellipsis and never wraps, and the date, written compactly ("Nov 3"), keeps its width. In both, a cut value has its whole text in its `title` (as `Breadcrumbs` does) and in the page. `ArticlePage` draws it from its `byline` items, with `bylineAlign` for the alignment, at the width of what sits under it (a post: the text; an event: the whole column), with clear space (2.5rem) under it. Its test checks the labels, the hidden line, the missing box, the baseline and stacking classes, both alignments, the cut value, the label token and axe; the gallery shows two items and a long value at the start, and a post's bar with a short and a long name at the end.
- **`RelatedLinks`** (#1245) is a titled list of links to related pages, for a page's related content in `DetailLayout`'s `aside`: under the content on a phone, in the rail from `lg`. Each link is a `Link` of the `nav` variant, a tap tall, and nothing shows when there are no items. Its test covers the order, the targets, the heading, the list and axe; the gallery shows it.

## Shared pieces it uses

- `Figure` ([maps, figures and zoom](../maps-figures-zoom/README.md)); `BandBackdrop` ([photo surfaces](../photo-surfaces/README.md)); `DetailLayout` ([cards and layout](../cards-layout/README.md)).

## Rules and the tests that protect them

- The title band spacing is measured at six widths by `e2e/titleSpacing.spec.ts`; each component's behavior and accessibility: its `*.test.tsx` beside it (`MetaBar.test.tsx`).

## Boundaries

- It imports only from `src/platform/` and no business area (decision 0008); the kit-wide rules are in the [UI kit](../README.md).

## Decisions

- [0008](../../../../docs/architecture/decisions/0008-compose-modules-at-the-app-level.md); the shared rules every component follows: [component set](../../../../docs/ui/component-set.md).

## Known gaps

- None known.
