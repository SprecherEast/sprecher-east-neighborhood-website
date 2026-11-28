# World-Class UI/UX Design Standards

Design principles for creating a pixel-perfect, modern, intuitive neighborhood website. Everyone building UI, human or AI agent, must follow these standards — they are not aspirational, they are requirements.

Split by topic so a task loads only the part its files need (#1590). This entry is what every UI edit meets; the parts load by themselves for the files they govern, and any of them can be read by hand:

- [Spacing, colour, type and performance](ui-ux-foundations.md): the spacing scale, contrast ratios and colour pairs, typography, and Core Web Vitals. For CSS, themes, the theme and UI kit, pages and the site's UI.
- [Cards, buttons and motion](ui-ux-components.md): card variants, radius and padding, the three button tiers, hover and animation. For the UI kit, module UI and the rich-text renderer.
- [Layout, sections, images and navigation](ui-ux-layout.md): text alignment, image treatment, hero, strip, content and CTA sections, header, footer and breadcrumbs. For pages, the site module, the UI kit and the rich-text renderer.

## Design Philosophy

This website represents a real community. Residents will judge it in 3 seconds. If it looks amateur, they leave. If it looks polished, they trust it. Design quality is not a nice-to-have — it's the difference between a community platform people use and one they ignore.

**The standard**: Every page must look like it was designed by a top-tier product design team. Clean, modern, warm, and intentional. No element should look accidental or unfinished.

## Visual Hierarchy

Every page must have a clear visual hierarchy that guides the eye:

1. **Primary element** (hero heading, page title) — largest, boldest, most prominent
2. **Supporting content** (subheadings, key info) — clearly secondary but still prominent
3. **Body content** (paragraphs, lists) — comfortable reading size
4. **Tertiary elements** (metadata, captions, labels) — smaller, muted, but still legible

**Rules:**

- Headings must have enough size contrast with body text (at least 1.5x for h2, 2x for h1)
- Never use more than 3 font sizes on a single screen view
- Use font weight (not just size) to create hierarchy — `font-bold` for headings, `font-normal` for body, `font-light` sparingly
- Eyebrow text (category labels, section identifiers) uses `text-xs font-bold tracking-widest uppercase text-primary`

## Symmetry and Alignment

Baseline every agent follows without being told. Summary of the owner's direction (2026-11-04, recorded on #679): symmetry, same-line layouts, and flow. Summary of his decision (2026-11-05, voice call, recorded on #679): this baseline replaces any extras beyond that direction.

1. Align related elements to shared edges and baselines so nothing looks accidentally out of line.
2. Center elements accurately within their intended container, not merely within the screen.
3. Use consistent spacing, keeping related items closer together than unrelated groups.
4. Keep margins and padding equal wherever the layout calls for equal insets.
5. Preserve symmetry where intended and make asymmetry look deliberate and balanced.
6. Repeat the same alignment, spacing and structure across similar items.
7. Keep text, images, controls and sections proportionate to one another.
8. Make hierarchy clear so headings, primary actions and supporting details are easy to tell apart.
9. Provide readable contrast for text, controls and meaningful visual states.
10. Give equivalent components consistent type, size, color, borders and interaction states.
11. Prevent text overlapping, clipping or overflowing; make wrapping and truncation intentional.
12. Preserve image proportions, crop thoughtfully and never obscure the important subject.
13. Use enough white space to separate sections without creating unexplained gaps or isolated elements.
14. Keep typography readable and consistent, with comfortable line lengths and line spacing.
15. Inspect the finished page and fix awkward wrapping, stray items, uneven edges, collisions and accidental imbalance before calling it done.
16. Support keyboard navigation, visible focus states, and accessible labels / screen-reader text.
17. Make forms usable with clear labels and helpful error messages placed near the field.
18. Keep motion subtle and purposeful, not decorative, and respect reduced-motion preferences.

**On small screens** the order is the page menu at the top, then the page content, then the related content at the bottom.

## Accessibility (Non-Negotiable)

- **Focus indicators**: Visible focus ring on all interactive elements (`focus-visible:ring-2 ring-primary ring-offset-2`)
- **Skip to content**: Link at top of page for keyboard users
- **Semantic HTML**: Use `<main>`, `<nav>`, `<article>`, `<section>`, `<aside>`, `<header>`, `<footer>`
- **ARIA labels**: On icon-only buttons, decorative elements, and complex widgets
- **Form labels**: Every input must have an associated `<label>` — never placeholder-only
- **Error messages**: Use `role="alert"` with `aria-live="assertive"`
- **Color alone**: Never convey information through color alone — always pair with text or icons

## Common Anti-Patterns (Never Do These)

- A card preview inside an article's layout, in any mode (the owner's rule, 2026-10-31, Claude in Chrome side panel, recorded on #532)
- Empty sections with no content — hide them entirely, don't show empty boxes
- Text that disappears in dark/light mode — always test both themes
- Huge whitespace gaps between header and content
- Tiny, hard-to-tap buttons on mobile
- Text overflowing its container at any viewport width
- Images with wrong aspect ratio (stretched or squished)
- Inconsistent border radius (mixing rounded-lg, rounded-xl, rounded-2xl randomly)
- Multiple font families on the same page
- Raw unstyled HTML elements (links without hover states, inputs without focus styles)
- Content that requires horizontal scrolling
- Orphaned single words on their own line in headings (use `text-balance` or `text-pretty`)
- Centered multi-paragraph text blocks — left-align body content, center only short headlines and CTAs
