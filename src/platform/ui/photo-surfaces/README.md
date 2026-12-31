---
name: 'Photo surfaces'
type: feature
summary: 'faded photo backdrops and the two frosted glass looks.'
aliases: ['backdrop', 'glass panel']
relationships: []
---

# Photo surfaces

The surfaces that put text over a photo. Props, variants and where each is used: [layout and page structure](../../../../docs/reference/components/layout.md) and [sections and page headers](../../../../docs/reference/components/sections.md). Build the reference with `npm run docs:generate`.

## How the pieces link

- `BandBackdrop` sits behind the `PageHeader` band ([article pages](../article-pages/README.md)); `PageHero` holds the home description in a `GlassPanel`.

## Behaviors and events

- **`BandBackdrop`** (#1024) is the faded photo behind the title band of a post or an event (`PageHeader` `variant="band"`, `backdrop`). It is edge to edge inside the band, grayed (`grayscale-50`), faded (`opacity-60`) and washed with a `--surface` scrim (`bg-surface/50`), so the photo reaches the title at 30% of its strength; those two numbers are `BAND_PHOTO_ALPHA` and `BAND_SCRIM_ALPHA` in the theme contract, and `themes.test.ts` checks the title's colour on the band over a black and over a white photo, in light and dark, so contrast holds whatever the photo. A band's category badges sit on a solid plate (`BadgeList plated`), since a badge's tint is see-through. The backdrop is one crop per screen size (phone under `md`, tablet from `md`, desktop from `lg`), each an upload with its own focal point; a photo several sizes use is drawn once, and an image not shown at the screen's size is not loaded. It adds no height: it fills the band. Nothing set is the plain band, with identical markup. It is a decoration (hidden from assistive tech, empty alt) and loads lightly (`IMAGE_QUALITIES.backdrop`, `sizes="100vw"`, no early load). Its test checks all of this and axe; the gallery shows it in the headers entry.
- **`PageBackdrop`** (#777) draws an editor's photo faded and grayed behind a page, under its text. The photo fills the top 28 rem of the page and is washed into the theme's background at both ends, so it is felt rather than seen and leaves no edge; it is never placed between a title and its content. It is a decoration: hidden from assistive tech, empty alt, no motion, and the field takes pictures only (`imagesOnly`). It is the page's first picture, so it loads at once at high fetch priority (`Media`'s `firstScreen`, #2036), unless the page's hero draws a photo of its own: the page then passes `firstScreen={false}` (from the site module's `heroHasPhoto`) and the backdrop loads lazily, so a page has one early picture. It uses the lighter `IMAGE_QUALITIES.backdrop`. Inside it, for **all of the page's content** and not only the photo's area, muted text becomes a mix of the main text colour and the background, and primary-coloured text takes `primary-strong`, so text keeps AA contrast over the photo in light and dark. With no photo it draws only its children, so a page without one is unchanged. Its test checks these with axe.
- **`GlassPanel`** (#1278, #1292, #1301) is the frosted glass of the home hero, lifted out so anything that sits on a photo can use it: a rounded box with a faint `on-image` border, a soft shadow, a strong blur of what is behind it that keeps its color, a faint sheen from the top left and a glow along the top edge (no flat white tint, which read as gray), holding `on-image` text. There is one look, the same in light and dark, and no variant for it; `className` is for layout only. It carries its own darkening layer from the `scrim` token (`bg-scrim/55`, `GLASS_SCRIM_ALPHA` in the theme contract) under the glass, so its text measures 4.5:1 or better over a very bright photo (`#d0d0d0`), a mid shade and black in both modes (a pure white photo is not guaranteed, #1301); its test proves it from the theme's real colours. `PageHero` holds the home description in it.

- **`GLASS_SURFACE`** (`glassSurface.ts`, #1463) is the other glass: a class string for a panel that floats over busy, moving content in the page's own colours, such as the system map's controls, details, legend and overview. It is the card colour at `GLASS_CARD_ALPHA` (88%) over a blurred, slightly saturated backdrop, with a hairline border, a soft shadow and the card's text, so it follows light, dark and every theme; it turns solid where the browser cannot blur or the reader asked for less transparency. The caller adds only the shape (radius, padding).

## Shared pieces it uses

- `IMAGE_QUALITIES.backdrop` and `BAND_PHOTO_ALPHA`, `BAND_SCRIM_ALPHA` and `GLASS_SCRIM_ALPHA` from the [Theme](../../theme/README.md) contract.

## Rules and the tests that protect them

- **Text on a photo stays readable:** `GlassPanel` is the one frosted-glass look and keeps 4.5:1 text over a very bright photo; a title band photo is dimmed so its title meets WCAG AA (`GlassPanel.tsx`, `BandBackdrop.tsx`, #1278, #1024; `GlassPanel.test.tsx`).
- **Text on the glass surface stays readable:** text and quieter text measure 4.5:1 or better over the page and over every chart colour behind it, in light and dark, and the surface turns solid without blur (`glassSurface.test.ts`).

## Boundaries

- It imports only from `src/platform/` and no business area (decision 0008); the kit-wide rules are in the [UI kit](../README.md).

## Decisions

- [0008](../../../../docs/architecture/decisions/0008-compose-modules-at-the-app-level.md); the shared rules every component follows: [component set](../../../../docs/ui/component-set.md).

## Known gaps

- None known.
