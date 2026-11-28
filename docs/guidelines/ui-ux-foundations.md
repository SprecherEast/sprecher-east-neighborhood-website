# UI/UX design: spacing, colour, type and performance

Part of the [UI/UX design guidelines](ui-ux-design.md), split by topic so a task loads only the part its files need. The principles every UI change meets (hierarchy, symmetry and alignment, accessibility, anti-patterns) are in [`ui-ux-design.md`](ui-ux-design.md); the rules here bind the same way.

## Spacing System

Consistent spacing creates visual rhythm. Use Tailwind's spacing scale exclusively:

- **Section spacing**: `py-16 md:py-20 lg:py-24` between major page sections
- **Content gaps**: `gap-6 md:gap-8` for grid/flex layouts
- **Element spacing**: `space-y-4` or `space-y-6` for stacked elements within a section
- **Container padding**: `px-4 sm:px-6 lg:px-8` for horizontal page padding
- **Card padding**: `p-6 md:p-8` for card interiors

**Rules:**

- Never use arbitrary spacing values — stick to the Tailwind scale (4, 6, 8, 10, 12, 16, 20, 24)
- Spacing between sections should be generous — white space is not wasted space, it's breathing room
- Related elements have tighter spacing; unrelated elements have more separation
- The gap between a heading and its content should be smaller than the gap between two sections

## Color and Contrast

**WCAG AA minimum contrast ratios are mandatory:**

- Normal text (< 18px): **4.5:1** contrast ratio against background
- Large text (>= 18px bold or >= 24px): **3:1** contrast ratio
- UI components and icons: **3:1** against adjacent colors

**Rules:**

- `text-foreground` on `bg-background` — primary readable combination
- `text-muted-foreground` on `bg-background` — secondary text (verify contrast!)
- `text-foreground` on `bg-surface` — cards and elevated surfaces
- Never place `text-muted-foreground` on `bg-surface` without verifying the combination meets 4.5:1
- `text-primary-foreground` on `bg-primary-fill` must meet 4.5:1 in both modes (the theme contract test checks it)
- **Dark mode is not optional** — every color combination must be tested in both themes
- If text is invisible or hard to read in ANY theme, it's a critical bug — fix immediately

**Testing contrast:**

- Use Playwright (the Playwright MCP server, or a Playwright script) to screenshot in both light (`data-theme="light"`) and dark (`data-theme="dark"`) modes
- Visually inspect every text element against its background
- When in doubt, increase contrast — readability always wins over subtlety

## Typography

- **Font family**: Poppins (already loaded through `next/font/local`, from the font files in `src/platform/theme/fonts/`)
- **Body text**: `text-base` (16px) minimum — never smaller for readable content
- **Line height**: `leading-relaxed` (1.625) for body paragraphs, `leading-tight` (1.25) for headings
- **Max line width**: `max-w-prose` (65ch) for long-form text — lines longer than 75 characters are hard to read
- **Letter spacing**: Default for body, `tracking-tight` for large headings, `tracking-widest` for eyebrow labels

## Performance

- **Core Web Vitals targets**: LCP < 2.5s, FID < 100ms, CLS < 0.1
- **Images**: Always use `next/image` with proper sizing. Hero images get `priority`. Below-fold images lazy-load.
- **Fonts**: Poppins is loaded via `next/font` with `display: swap` — no FOIT
- **CSS**: Tailwind purges unused styles. Never add custom CSS when Tailwind utilities work.
- **JavaScript**: Minimize client-side JS. Default to Server Components. Only use `'use client'` for interactivity.
