# Next.js 16 and Tailwind CSS v4 Patterns

Technical patterns for Next.js App Router pages and Tailwind styling in this codebase.

Split by topic (#1590): this entry is what components, styles and themes meet; the parts load for the files they govern.

- [Routes, metadata and caching](nextjs-tailwind-routes.md): page routes, metadata, caching, the site address. For pages, routes, the proxy, config, SEO and shared helpers.
- [Dates and timezone](nextjs-tailwind-dates.md): the site timezone, day-only dates, date helpers. For the events, posts and roadmap pages, their UI, and shared helpers.

## Server vs Client Components

- Default to Server Components (no directive needed)
- Push `'use client'` to leaf components that need interactivity (forms, theme toggle, search)
- Use children-as-props pattern to keep parents as Server Components
- Never import server-only code (Payload, fs, crypto) in client components

## Styling Rules

**IMPORTANT**: Never use inline CSS (`style={}`) or hardcoded hex colors. All styling goes through Tailwind utility classes using design token names.

- Use semantic token classes: `bg-primary`, `text-foreground`, `border-border`, `bg-surface`
- Token names are listed in `src/platform/theme/tokens.ts`; their values are in `src/themes/default/theme.css`
- On photos use `text-on-image` and `scrim` overlays (`from-scrim/60`); on brand bands `text-primary-foreground`; for dark chrome (admin bar, code) `bg-inverse` and `text-inverse-foreground`. Lint fails on a raw palette class (`text-white`, `bg-blue-500`) or a hex/`rgba()` colour in a class (`eslint.theme.config.mjs`, #146)
- Dark mode uses `[data-theme='dark']` selector — tokens auto-switch, no manual dark: prefixes needed for token colors
- Container: use the `container` class (max-width with auto margins)
- Sizes the whole site shares (the article reading width, a short page's least height, a list page's top and bottom space, the home hero's spaces and fade) are variables in `globals.css` with their classes in `src/platform/ui/layoutSizes.ts`: import `READING_WIDTH`, `PAGE_MIN_HEIGHT`, `PAGE_SHELL` or the `HERO_*` classes, never type `48rem`, `60vh` or `14px` again (#616, #1304)
- The system map (developer site, #1463) follows the site's light or dark mode in a green family: `map-surface`, `map-glow`, `map-panel`, `map-accent` and `map-accent-strong` are set for each mode, and the map's own stylesheet maps the kit's tokens onto them inside the map. Nothing else uses them.
- Chart colours are `chart-1` to `chart-6` (`bg-chart-1`, `text-chart-1`, `fill-chart-1`…). Use them in order: adjacent pairs are only clean that way. A chart can ask for the warm set (orange and gray, `chart-warm-1` to `chart-warm-6`), which meets the same contrast pairs. Colour is never the only cue: some neighbouring pairs are close for colour-blind readers (blue-yellow separation is low), so every chart also has direct labels, gaps between marks or hatching. Each passes 3:1 on `background`, `surface` and `card` in light and dark (`CHART_PAIRS`, checked by `themes.test.ts`, #659). The one exception is the breakdown chart's seven-step ramp (`chart-ramp-1` to `chart-ramp-7`, orange through green to gray, #866): its pale steps cannot reach 3:1 on a light page, so every mark carries the thin `chart-ramp-edge` outline and its amount as text. Text never sits on a colored mark: values and labels use the text tokens. Never use red or green to show up or down (neutrality rule in `brand-voice.md`)
- Font: Poppins, defined once in `src/platform/theme/fonts.ts` with `next/font/local` over the latin and latin-ext files in `src/platform/theme/fonts/` (licence next to them), applied by the root layout as the `--font-poppins` and `--font-poppins-ext` CSS variables (latin-ext is not preloaded, limited by `unicode-range`, and listed first in `font-sans`, since `--font-poppins` carries next/font's Arial fallback). The component showcase serves the same files (`.storybook/fonts.css`)

## Design Tokens

Each token is named in `src/platform/theme/tokens.ts` and valued, for light and dark, in
`src/themes/default/theme.css`: that file is the one place the values live. Components use them
through the Tailwind classes `src/platform/theme/tailwind.css` maps them to (`bg-primary`,
`text-muted-foreground`). How the pieces fit is in the
[theme note](../../src/platform/theme/README.md).

## Images

- Use `next/image` for all images — never raw `<img>` tags
- Set `firstScreen` on the first screen's largest picture only, one per page (the title photo or hero): the kit's `Media` and `Figure` map it to `loading="eager"` with `fetchPriority="high"`, as Next.js 16's image docs advise over `preload`; every other image stays lazy
- Below-fold images use default lazy loading
- Payload Media component (`src/platform/ui/Media.tsx`) handles both image and video

## Responsive Design — 6-Viewport Testing

Changes that affect rendering (CSS, Tailwind classes, HTML structure, component markup) **must** be visually verified at 6 viewports before committing. Use Playwright (the Playwright MCP server, or a Playwright script) to screenshot affected pages. Skip for backend-only, config-only, or docs-only changes.

**Test viewports (min + max of each breakpoint range):**

| #   | Name      | Width  | Represents                      |
| --- | --------- | ------ | ------------------------------- |
| 1   | Mobile S  | 320px  | iPhone SE, smallest phones      |
| 2   | Mobile L  | 430px  | iPhone 15 Pro Max, large phones |
| 3   | Tablet S  | 768px  | iPad Mini, small tablets        |
| 4   | Tablet L  | 1024px | iPad Pro 11", large tablets     |
| 5   | Desktop S | 1280px | Laptops, small monitors         |
| 6   | Desktop L | 1920px | Full HD monitors                |

**Tailwind breakpoints (for reference):**

- `sm: 640px` — mobile → tablet transition
- `md: 768px` — tablet starts
- `lg: 960px` — desktop starts (a phone's "desktop site" mode is about 980px wide, #545)
- `xl: 1280px` — wide desktop
- `2xl: 1536px` — ultrawide

**Responsive CSS rules:**

- Mobile-first: base styles are for 320px, then layer `sm:`, `md:`, `lg:`, `xl:` overrides
- Never hardcode pixel widths on content elements — use `max-w-*`, `w-full`, percentages, or grid/flex
- Test text wrapping at 320px — long titles and descriptions must not overflow
- Images must be `w-full` or responsive within their container — never fixed dimensions that break on small screens
- Touch targets (buttons, links) must be at least 44x44px on mobile (WCAG 2.5.8)
- Horizontal scrolling on any page at any viewport is a bug — fix immediately
- Use `container` class for consistent max-width with auto margins across breakpoints

**Workflow:**

1. Make the UI/UX change
2. Start dev server if not running (`npm run dev`)
3. Screenshot affected pages at all 6 viewports with Playwright
4. Inspect each screenshot — check alignment, spacing, text wrapping, image sizing, touch targets
5. Fix any issues found
6. Re-screenshot to verify fixes
7. Only commit when all 6 viewports look correct
