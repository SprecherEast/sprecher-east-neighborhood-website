# UI/UX design: layout, sections, images and navigation

Part of the [UI/UX design guidelines](ui-ux-design.md), split by topic so a task loads only the part its files need. The principles every UI change meets (hierarchy, symmetry and alignment, accessibility, anti-patterns) are in [`ui-ux-design.md`](ui-ux-design.md); the rules here bind the same way.

## Text Alignment and Layout Balance

**Default to left-aligned text for content sections.** Centering paragraph text is the hallmark of amateur design — it signals "I didn't know what else to do." Professional layouts create visual interest through asymmetry and intentional weight distribution.

**When centering works** (short, punchy, symmetrical):

- Hero headlines (single sentence, under ~10 words)
- CTA banners with a single sentence + buttons
- Stat numbers and their labels
- Footer taglines
- Empty states and loading messages

**When centering looks cheap** (never do this):

- Multi-paragraph content sections (About, descriptions, body copy)
- Card grids or lists
- Navigation menus
- Form layouts
- Long-form body copy (multi-sentence or multi-paragraph text blocks)

**What to do instead of centering content sections:**

- Left-align the text with `max-w-prose` for comfortable reading width
- Add visual weight to the right side: an image, illustration, or CTA card
- Use the natural left-to-right reading flow — the eye starts left, so put content there
- Let whitespace on the right breathe rather than centering the text to fill it
- For two-element layouts: text left (60-65% width), visual element right (35-40% width)

The goal is **visual balance**, not centered text. A left-aligned text block with a photo on the right is more engaging than the same text centered with nothing around it.

## Image Treatment

- **Hero images**: Full-bleed with gradient overlay for text readability. Pattern: `relative overflow-hidden` container + `absolute inset-0 object-cover` image + gradient overlay div
- **Section images**: `rounded-2xl overflow-hidden shadow-lg` for standalone images
- **Card thumbnails**: Consistent aspect ratio (`aspect-video` or `aspect-[4/3]`) with `object-cover`
- **All images**: Must have meaningful `alt` text. Use `next/image` with proper `width`/`height` or `fill`
- **Missing images**: Show a styled placeholder — never a broken image icon or empty space

## Section Patterns

### Hero Sections

- A compact hero for the home page, laid out from its photo's horizon (the title above it, the description and buttons below it, the photo fading into the page; see the site note, #1304), and a band of `min-h-[var(--page-min-height)]` for landing pages. A post or event header is not a hero: it is a short photo band, `min-h-[clamp(16rem,42svh,28rem)]`, with the title on it, so the article starts on the first screen; neither an event's when and where nor a post's author and date are on the photo: they are one metadata bar above the text and a groove line, an event's left-aligned and a post's right-aligned in small type (the owner's requests, 2026-11-02, Claude in Chrome side panel, recorded on #571, 2026-11-06, recorded on #774, and 2026-11-11, recorded on #1055)
- Background image with dark gradient overlay (`from-foreground/70 via-foreground/50 to-transparent`)
- `text-on-image` on a `scrim` overlay for maximum contrast (never raw `white`/`black`: themes set these)
- Clear CTA buttons at the bottom of the hero content

### Feature/Stats Strips

- Full-width colored background (`bg-primary-fill` with `text-primary-foreground`)
- 3-4 items in a horizontal row (responsive: stack on mobile)
- Short, punchy text — numbers or 2-3 word labels

### Content Sections

- Alternating backgrounds (`bg-background` and `bg-surface`) to create visual separation
- Two-column layouts on desktop, single column on mobile
- Each section has: eyebrow label, heading, body text, optional CTA

### CTA Banners

- Full-width with `bg-primary` or gradient background
- Centered text with 1-2 CTA buttons
- Used between major sections to drive engagement

## Navigation

- **Header**: Fixed/sticky, clean, minimal. Logo left, nav center or right, CTA button far right
- **Mobile nav**: Full-screen overlay or slide-in drawer — never a cramped dropdown
- **Active state**: Current page link has `text-primary font-semibold` or underline indicator
- **Footer**: Organized in 3-4 columns, includes all important links, contact info, and legal text
- **Breadcrumbs**: On all inner pages, small and unobtrusive, using `text-muted-foreground`
