---
name: 'Theme'
type: platform-area
summary: 'tokens, light and dark, theme options.'
aliases: ['design tokens', 'dark mode']
relationships: []
---

# Theme

How the site's look is themed: where each colour and size token is named and valued, how a visitor's light or dark choice reaches the page, and how a theme adds a decoration. No content type or route is involved (a theme is chosen at build, not in the CMS), so the generated reference has nothing on it. Rules: [`nextjs-tailwind.md`](../../../docs/guidelines/nextjs-tailwind.md). Part of the Design system group of the [architecture model](../../../docs/architecture/decisions/0026-architecture-model.md) (§1.2). Read next: the [UI kit](../ui/README.md), whose components use these tokens.

## How the pieces link

- **One token, three files:** a token is named in `tokens.ts`, valued in `src/themes/<name>/theme.css` (a light block and a dark block), and mapped to Tailwind classes in `tailwind.css` (`--color-primary: var(--primary)` gives `bg-primary`); `themes.test.ts` checks every theme folder sets every token (`themeFile.ts` reads the CSS).
- **The active theme:** each name in `registry.ts` has a folder in `src/themes/`; `ACTIVE_THEME` is the one the site shows and `src/app/(frontend)/globals.css` imports its `theme.css` (`registry.test.ts` checks they agree). What tokens cannot express is a theme option with defaults in `options.ts` (decision 0012).
- **Fonts:** Poppins is defined once in `fonts.ts` (`next/font/local`) over the files in `fonts/` (SIL OFL 1.1), latin preloaded and latin-ext loaded only when a page needs a letter the first lacks; the Storybook showcase declares the same faces (`.storybook/fonts.css`, kept equal by `.storybook/fonts.test.ts`).
- **Chart colours:** `chart-1` to `chart-6`, a warm set (`chart-warm-1` to `-6`, used inside `data-chart-palette="warm"`) and a seven-step ramp for breakdowns (`chart-ramp-1` to `-7`); [Charts and data displays](../ui/chart/README.md) draw with them.
- **The system map's surface:** `map-surface`, `map-glow`, `map-panel`, `map-accent` and `map-accent-strong` (`both`, set for each mode) are the developer site's map: a near-black green surface with a dim green glow in dark mode, a light mint surface with a luminous middle in light mode; its own stylesheet maps the kit's tokens onto them inside the map (#1463). Their contrast is checked by the map's tests (`developer/app/map/palette.contrast.test.ts`), not by `CONTRAST_PAIRS`.
- **Used by:** the [UI kit](../ui/README.md); rich-text colours (`tailwind.config.mjs`) are token variables too, so a theme recolours posts ([Rich-text adapter](../richtext/README.md)).
- **Libraries doing real work:** Tailwind CSS (tokens map to its classes), `next/font`.

## Behaviors and events

- **`InitTheme.tsx`** sets `data-theme` on `<html>` as soon as the framework's code has loaded, which on a slow first load can be after the first paint, so a dark visit may show light first (#421): the stored choice, else the system's dark preference, else `defaultTheme` (`theme.ts`). `ThemeProvider.client.tsx` repeats this on mount, because a 404 is served without the layout's `<head>` (#413), and follows later system changes while nothing is stored; `setTheme(null)` means Auto.
- **`THEME_SCRIPT`** (`InitTheme.tsx`) is that script as text. The developer pages put it in their `<head>` as a plain script, because `next/script` runs it only once the framework's code has loaded, so there it runs before the body is read and the right theme is painted from the start (#1531). Their header's switch calls `setTheme`.
- **`TabLinkScript.tsx`** is a plain script in `<head>` that reads the address's `#…` part once and, as the page arrives, writes `data-tab-open` on the tabs whose link target it names, before the browser draws them; `tabs.css` shows that tab until the tabs' own script is ready, and reads the browser's `:target` too, which alone came too late on a slow first load (#1309, #1844; `TabLinkScript.test.tsx`, the slow-load case in `e2e/tabLink.spec.ts`). It is not `next/script`: an inline `beforeInteractive` script runs only once the framework's code has loaded.
- **`ThemeSelector.client.tsx`** (Auto, Light, Dark) works but is rendered nowhere, so dark mode follows the device (`docs/ui/evidence.md`).
- **`ThemeDecoration.tsx`** is rendered once in the root layout and draws the active theme's `decoration` option, or nothing (the default has none); its layer is hidden from assistive technology, takes no clicks and its movement stops within 5 seconds and does not start under reduced motion (`decorations.css`, #409).
- **Effects run only when motion is allowed:** `chart-reveal`, `chart-fill-x`, `disclosure-expand` (`expand.css`; its 500 ms is `EXPAND_MS` in `src/platform/ui/motion.client.ts`, held equal by a test), `total-pulse` (`TOTAL_PULSE_MS` in `ShareBill.tsx`, held equal by `ShareBill.test.tsx`) `toast-motion` and `nav-progress-grow` (the page-move bar's creep, `loading.css`, #1966); otherwise things just appear or change (`tailwind.css`).
- **The home hero** has two utilities: `hero-geometry` works the photo's height and horizon out of its width, its ratio and the focal point, and `hero-fade` is the eased fade into the page colour (`tailwind.css`, #1304; `heroFade.test.ts`).

## Shared pieces it uses

- `Field` from the [UI kit](../ui/README.md) for the selector. The layout (`src/app/(frontend)/layout.tsx`) joins `InitTheme`, `TabLinkScript`, `Providers` and `ThemeDecoration`.

## Rules and the tests that protect them

- **Every theme sets every token,** in light and dark when the token is marked `both` (`diagram-marker`, `radius`, `type-fine` and `type-list-row` are `base`, set once); dark inherits a light token it leaves out (`tokens.ts`, `themeFile.ts`; `themes.test.ts`).
- **Contrast is checked in both modes:** text pairs 4.5:1, chart marks and control borders 3:1, tinted and scrim backgrounds included; the pale breakdown steps sit outside the 3:1 pairs and carry a thin outline and their amount as text (`CHART_PAIRS` in `tokens.ts`, #659, #866; `themes.test.ts`).
- **Tones:** `info` is blue, work that is open is green (`success`), done is purple (`done`), each with a `-strong` text colour; orange text is `accent-strong`, since the plain accent is too light to read (`tokens.ts`, #818, #946, #1118; `themes.test.ts`).
- **Text over a photo stays readable:** a title band's photo is faded by `BAND_PHOTO_ALPHA` and `BAND_SCRIM_ALPHA` and the glass panel is darkened by `GLASS_SCRIM_ALPHA`, so the title passes WCAG AA over a black or a white photo and glass text over a bright gray (#1024, #1278; `themes.test.ts`, `src/platform/ui/GlassPanel.test.tsx`).
- **No raw colours in classes:** lint rejects raw palette classes and hex or rgb values (`eslint.theme.config.mjs`). A theme that sets no options gets every default (`options.test.ts`); the default theme is undecorated (`registry.test.ts`, `ThemeDecoration.test.tsx`).
- The stored or system theme is set on `<html>` when nothing else did (`ThemeProvider.client.test.tsx`); chart effects are screen-only and print keeps colours (`chartReveal.test.ts`, `chartPrint.test.ts`); rich-text colours cover every colour the typography plugin reads (`prose.test.ts`).

## Boundaries

- **May rely on:** itself, the [UI kit](../ui/README.md) (`ThemeSelector` uses `Field`), Tailwind CSS, `next/font` and the theme values in `src/themes/`; the Design system group has no Payload ([0026](../../../docs/architecture/decisions/0026-architecture-model.md) §1.2). `ThemeProvider` and `ThemeSelector` are client components, `InitTheme` and `ThemeDecoration` are not.
- **Must not rely on:** any business area (lint enforces it, G3), Payload, generated types or platform services (lint enforces it, G7). Business areas reach it only through `src/platform/`.
- **To remove:** nothing in the model's inventory touches it; no item in 0026 §3.1 names the theme.

## Decisions

[0006](../../../docs/architecture/decisions/0006-clean-layers-and-pluggable-themes.md), [0012](../../../docs/architecture/decisions/0012-runtime-themes.md).

## Known gaps

- The theme is fixed per build; there is no runtime switching between themes yet (`ACTIVE_THEME`, decision 0012, #370).
- `InitTheme` guards `localStorage` with try/catch, but `ThemeProvider` and `ThemeSelector` read it unguarded, so a browser that blocks storage can throw there.
