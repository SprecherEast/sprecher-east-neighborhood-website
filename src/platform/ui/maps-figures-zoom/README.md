---
name: 'Maps, figures and zoom'
type: feature
summary: 'pictures, captions, credits, enlarge dialog and the map embed.'
aliases: ['map embed', 'figure', 'zoom', 'media']
relationships: []
---

# Maps, figures and zoom

How the kit draws a picture, a floated figure, the enlarge dialog and the map. Props, variants and where each is used: [media](../../../../docs/reference/components/media.md). Build the reference with `npm run docs:generate`.

## How the pieces link

- **Media:** `Media` picks `VideoMedia` for a video mime type, else `ImageMedia`; upload paths stay relative so Next optimizes them as local images, with the image's `updatedAt` as cache key (`Media.tsx`, `ImageMedia.client.tsx`, `src/platform/lib/getMediaUrl.ts`). A picture that must stay cropped keeps its subject in view through the upload's focal point (`atFocalPoint`, `src/platform/lib/focalPoint.ts`, #1013); cards never pass it. Next makes the copies a page loads from the stored original, which it never changes: content pictures at quality 90 (`IMAGE_QUALITIES.full`, the lowest that looks the same at 1920 wide) and never wider than 1920 pixels (`images.deviceSizes` in `next.config.js`, `src/app/imageSettings.test.ts`, #2278). A picture smaller than the screen passes `size`, or it loads a copy made for the whole screen; an event card passes `CARD_PICTURE_SIZES` from `layoutSizes.ts`, and a news card still passes a third of the screen at every width. One flag, `firstScreen` (#2036), marks the first screen's largest picture, one per page (a post's or an event's title photo, a hero's photo, or else a page's backdrop): it maps to `loading="eager"` with `fetchPriority="high"`, which Next.js 16's image docs advise over `preload` (the picture is in the page's HTML, so it needs no head link); every other picture is lazy (`loading="lazy"`). `Figure` passes its own `firstScreen` to the small picture only.

## Behaviors and events

- **`MapEmbed`** (#764, #884, #1419) is a small map picture with its text, filling the width it is given: the page's Section decides how wide it is and where it sits. It reads its own width (a container query): below 48rem the picture sits over the text; from 48rem the text is on the left (62.5%) and the picture on the right (37.5%), centred on each other. It opens a live Google map in a `Dialog` when a neighbor taps the picture (mouse and touch only; the keyboard uses the next two), the expand icon over its top-right corner (#1426, the look `Zoom`'s icon has, one shared definition) or the "View the larger map" button. The frame is created only after that tap, so the page asks Google for nothing before it, and then Google receives the visit (the page's origin only, `strict-origin-when-cross-origin`). Only Google's keyless embed addresses ("Embed a map" and My Maps) are accepted (`toGoogleMapsEmbedUrl`); with none, the picture and text show and there is no button. Its test checks the closed and the open dialog with axe (the frame removed, since jsdom can't run axe across one), the gallery shows both states, and its props are in the [media page](../../../../docs/reference/components/media.md).
- **`Figure`** (#816) is a small picture that floats right in an article, about two fifths of the text column by default (`size`: `third`, `two-fifths`, `half`, or `half-then-third` for `FeaturedImage`), with the text wrapping on its left from `md` up; `zoom={false}` draws only the picture and its caption, with no expand icon or dialog (`FeaturedImage` does, so the picture starts on the text's first line); below `md` it fills the column between paragraphs. Its label ("Figure 2-9") sits in a neutral badge with the short caption. `overlay` (#1829) is drawn over the small picture's top-left corner, never over the caption: the picture then sits in a box that is placed and a size container, so the mark can size itself from the picture's width (an event's `DateBadge`, through `FeaturedImage`); without one there is no extra box. A click or tap on the picture, or on the small expand icon over its top-right corner (#1156: icon only, 44 px, on a dark translucent backing, always visible, named "Enlarge: <title>"), opens the `Zoom` dialog with the large picture, and beside it (under it on a narrow screen) the long caption and the numbered key: the key never shows in the small view. Its test covers the float classes, the size, the icon-only control, the dialog and axe; the gallery shows it. `FigureBlock` (#817) is the editor's block: it maps the stored fields to `Figure`'s props and is shown by the same gallery entry; its test checks the render and axe.
- **`Zoom`** (#815) is a small view that opens larger in a full-screen `Dialog`: the Enlarge button, or a click or tap on the small view, opens it, with focus kept in the dialog and returned to the button on close. The optional `aside` (a legend, a long caption) shows beside the large view from `lg` and under it below, and never in the small view; without a `large` view the small view itself moves into the dialog, drawn once. `trigger="icon"` swaps the text button for an icon-only control over the small view's top-right corner (`Figure`'s, #1156); a chart keeps the text button. With scripting off the control is hidden. `ChartZoom` is a thin caller of it, and `Figure` (#816) is another. Its test covers both layouts, the keyboard, focus return and axe, and the gallery shows it.
- **`Figure`** floats a small picture right from `md`; its long caption and the larger picture show only in the `Zoom` dialog, opened by an expand icon on the picture (`Figure.tsx`, `Zoom.client.tsx`, #816, #1156).
- **`MapEmbed`** draws a live map only when `toGoogleMapsEmbedUrl` accepts the address and creates the frame only once the dialog opens; the picture carries the same expand icon as `Zoom` (`EXPAND_ICON_BUTTON` in `layoutSizes.ts`, #1426) over its top-right corner, a button of its own opening the same dialog; the picture's own button is for mouse and touch only (out of the tab order), so the keyboard meets two stops, the icon and the text button (`MapEmbed.client.tsx`).

## Shared pieces it uses

- `Dialog` ([dialogs and menus](../dialogs/README.md)); `toGoogleMapsEmbedUrl` and the focal-point helper in [Shared kernel](../../lib/README.md); `EXPAND_ICON_BUTTON` in `layoutSizes.ts`.

## Rules and the tests that protect them

- A picture that must stay cropped keeps its subject in view through the upload's focal point; each component's behavior and accessibility: its `*.test.tsx` beside it (`Figure.test.tsx`, `MapEmbed.client.test.tsx`).

## Boundaries

- It imports only from `src/platform/` and no business area (decision 0008); the kit-wide rules are in the [UI kit](../README.md).

## Decisions

- [0008](../../../../docs/architecture/decisions/0008-compose-modules-at-the-app-level.md); the shared rules every component follows: [component set](../../../../docs/ui/component-set.md).

## Known gaps

- None known.
