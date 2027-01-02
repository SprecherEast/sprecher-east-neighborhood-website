# Frontend patterns: backdrops and glass

Part of the [frontend pattern library](README.md): frosted glass, photo backdrops, and which placeholder photo goes where. Snippets are templates: adapt
them to the component, and hold them to [the same standards as production code](../development-docs.md#documentation-is-code).

## Glassmorphism Components

### Pattern: Glass Card

A frosted glass panel for text that sits on a photo or a busy backdrop. It is the shared
`GlassPanel` (`src/platform/ui/GlassPanel.tsx`, #1278): the home hero's glass, one look in light and
dark, with no variants. It darkens itself with a `scrim` layer, so its `on-image` text keeps 4.5:1
or better over a very bright photo, a mid gray and black (not a pure white photo, #1301). Never write glass classes again, and never add a lighter, darker or
tinted version: a look the panel lacks is a change to the panel.

```tsx
<GlassPanel className="mt-3">
  <p className="text-base leading-relaxed text-on-image/90">Card content</p>
</GlassPanel>
```

### Pattern: Glass surface for floating panels

A panel that floats over busy, moving content in the page's own colours (the system map's controls, details,
legend and overview, #1463) uses the shared class string `GLASS_SURFACE` (`src/platform/ui/glassSurface.ts`):
the card colour, translucent over a blurred backdrop, a hairline border and a soft shadow, with card text, so it
follows light, dark and every theme. It turns solid where the browser cannot blur or the reader asked for less
transparency, and its test checks its text and quieter text at 4.5:1 over the page and every chart colour.
Use `GlassPanel` instead for light text over a photo. The caller adds the shape (radius, padding) only.

```tsx
<aside className={cn('rounded-2xl px-4 py-3', GLASS_SURFACE)}>…</aside>
```

---

### Pattern: Glass Navigation Bar

Frosted glass header that shows content scrolling beneath.

```tsx
<header className="fixed inset-x-0 top-0 z-50 border-b border-border bg-background/80 backdrop-blur-lg">
  <nav className="container flex h-[var(--header-height)] items-center justify-between">
    {/* Nav content */}
  </nav>
</header>
```

**Key:** `bg-background/80` (80% opacity of the background token) + `backdrop-blur-lg` (16px blur). The border adds a subtle edge.

---

## Section Backdrop Patterns

Where a backdrop goes is decided by rule 14 of
[images on the site](../images.md#images-made-for-the-site): behind the whole page, with a crop for
each screen size. No shared part does all of that yet: `PageBackdrop` covers the top of the page with
one crop, and the theme work decides how backdrops will look (#1268). The two patterns below put a
photo behind one section only; they are older, and rule 14 wins where they differ.

### Pattern: Faded Photo Backdrop

A section background photo at very low opacity — adds warmth and context without competing with content. The photo is felt, not seen.

```tsx
<section className="relative overflow-hidden bg-surface py-16 md:py-24">
  {/* Backdrop photo — extremely subtle */}
  <div className="pointer-events-none absolute inset-0 opacity-[0.06]">
    <Image src={backdropUrl} alt="" fill className="object-cover" />
  </div>
  {/* Optional: tinted overlay to blend photo into section bg color */}
  <div className="pointer-events-none absolute inset-0 bg-surface/60" />

  <div className="relative z-10 container">{/* Section content */}</div>
</section>
```

**Key:** `opacity-[0.06]` (6%) makes the image almost subliminal — you feel texture without consciously seeing the photo. The `bg-surface/60` overlay tints the image to match the section color so it doesn't clash.

**Tuning:** `0.04` = barely visible ghost, `0.06` = subtle texture, `0.10` = clearly visible backdrop, `0.15` = prominent (too much for most sections). Start at `0.06`.

**Dark mode:** Use `opacity-[0.04]` on dark backgrounds — dark sections need less image opacity to feel textured.

### Pattern: Tinted Photo Strip

A full-bleed section where a photo is visible but tinted with the brand color. More prominent than a backdrop — used for section dividers or visual breaks.

```tsx
<section className="relative overflow-hidden py-16 md:py-24">
  <div className="absolute inset-0">
    <Image src={photoUrl} alt="" fill className="object-cover" />
  </div>
  {/* Brand tint — photo visible but color-matched to the site */}
  <div className="absolute inset-0 bg-primary/80" />
  <div className="relative z-10 container text-on-image">{/* Content */}</div>
</section>
```

**Variants:**

- `bg-primary/80` — strong brand tint, text is white
- `bg-background/85` — soft wash, text stays dark (foreground)
- `bg-gradient-to-r from-primary/90 to-primary/70` — gradient tint reveals more image on one side

---

## Section Backdrop Photos

The site ships no stock backdrop photos. A backdrop is a real neighborhood photo in the media
library, never a file in `public/images/`, chosen and prepared as [Photos](../images.md#photos) says.

**Photo treatment rules:**

- Use `object-cover` so photos fill their container without distortion
- Upload the photo at full quality: the site sends the lighter backdrop copy itself
  (`IMAGE_QUALITIES.backdrop`)
- All backdrop images get `alt=""` (decorative, not informational)
