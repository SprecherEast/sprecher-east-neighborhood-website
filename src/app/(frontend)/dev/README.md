---
name: 'Component gallery'
type: feature
summary: 'dev-only page.'
aliases: ['gallery', 'dev gallery']
relationships: []
---

# Component gallery

One page, `/dev/gallery`, that draws each shared component, variant and state beside realistic sample data, so a change to the kit can be looked at in one place and at the six test widths. It exists only under `next dev`; a production build, a test run or anything else answers 404, so it never reaches residents or search engines. It is not in the CMS and shows no live content. The published showcase is Storybook ([UI kit](../../../platform/ui/README.md)); this gallery stays until the rest of the kit has stories.

## How the pieces link

- **One list drives it:** `galleryComponents.ts` lists the components shown; `page.tsx` composes the sections (`ActionsGallery`, `BadgeGallery`, `ChartGallery`, `FieldsGallery`, `ProgressGallery`, `SwitchGallery`, with its coloured switches, `TabsGallery` and the rest), each in its own file, with sample data in `sampleData.ts`, `blocksPostSample.ts` and `sectionTabsSample.ts`.
- **Menus:** `NavMenuGallery` shows the header menu in both layouts, and `PopoverMenuGallery.client.tsx` the kit's `PopoverMenu` in its `menu` and `glass` surfaces (not yet in `galleryComponents.ts`, like `NavMenu`).
- **Badges section:** `BadgeGallery` shows `Badge`, `CertaintyBadge` and `DateBadge`, the last beside a title and over three pictures, one wide enough for its full size, a narrower one where it shrinks and one under 20rem where it isn't drawn (`testing/dateBadgeFixtures.tsx`, shared with its story, #1829, #1840).
- **Page placeholder section:** `PagePlaceholderGallery` shows `PagePlaceholder` in its form and list shapes (#1966).
- **Actions section:** shows `Button`, `ButtonRow` (both alignments), `Link` and `SegmentedControl` in its default and comfortable sizes (`ActionsGallery.client.tsx`; `galleryComponents.ts`).
- **Rich text section:** `RichTextGallery` shows one timeline with every mark a step can have, its dates set long ago and far ahead so the marks are the same on any day (#2291).
- **What it shows:** the [UI kit](../../../platform/ui/README.md), the [charts](../../../platform/ui/chart/README.md) and the [Rich-text adapter](../../../platform/richtext/README.md) renderers, with the chart fixtures from `src/platform/lib/chart/fixtures.ts`; `docs/ui/component-set.md` and the generated components reference point readers to it.

## Behaviors and events

- **The page is off outside development** and, when it is on, asks search engines not to index it (`isGalleryEnabled.ts`, `page.tsx`).

## Shared pieces it uses

- Every shared component it displays, and `NOT_INDEXED` from `src/platform/seo`.

## Rules and the tests that protect them

- **The gallery never ships:** `isGalleryEnabled` is true only when `NODE_ENV` is `development` (`isGalleryEnabled.ts`; `isGalleryEnabled.test.ts`, `page.test.tsx`).

## Boundaries

- Imports the kit and the renderers; nothing imports it.

## Decisions

Issues #466 (the gallery) and #1424 (Storybook, which replaces it in time).

## Known gaps

- The kit's components are not all in `galleryComponents.ts`; the rest have no story either (#1424).
