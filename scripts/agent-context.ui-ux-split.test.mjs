/**
 * Proof that splitting the UI/UX design guideline lost nothing and loads less (#1608, part of #1590
 * and #1553): every line of the old `ui-ux-design.md` is listed by a phrase with its new home, the
 * rule built for each home loads for the files its task touches and not for others, and a typical
 * edit now loads less than it did. The baseline numbers were measured with
 * `npm run agent-context -- --for <file>` on `main` before the split.
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { loadedFor } from './agent-context.mjs'
import { namedFiles } from './agent-context.testkit.mjs'
import { GENERATED_DIR, buildRules, ruleName } from './agent-context-rules.mjs'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const GUIDELINES = 'docs/guidelines'
// Whitespace and bold markers collapsed, so a phrase matches across a line break
const read = (file) =>
  fs.readFileSync(path.join(root, file), 'utf8').replace(/\*\*/g, '').replace(/\s+/g, ' ')

/** Each line of the old `ui-ux-design.md` by a phrase, under the file that holds it now. */
const INSTRUCTIONS = {
  'ui-ux-design.md': [
    'World-Class UI/UX Design Standards',
    'Design principles for creating a pixel-perfect',
    'Design Philosophy',
    'This website represents a real community. Resi',
    'The standard: Every page must look like it was',
    'Visual Hierarchy',
    'Every page must have a clear visual hierarchy',
    'Primary element (hero heading, page title) \u2014 l',
    'Supporting content (subheadings, key info) \u2014 c',
    'Body content (paragraphs, lists) \u2014 comfortable',
    'Tertiary elements (metadata, captions, labels)',
    'Rules:',
    'Headings must have enough size contrast with b',
    'Never use more than 3 font sizes on a single s',
    'Use font weight (not just size) to create hier',
    'Eyebrow text (category labels, section identif',
    'Symmetry and Alignment',
    'Baseline every agent follows without being tol',
    'Align related elements to shared edges and bas',
    'Center elements accurately within their intend',
    'Use consistent spacing, keeping related items',
    'Keep margins and padding equal wherever the la',
    'Preserve symmetry where intended and make asym',
    'Repeat the same alignment, spacing and structu',
    'Keep text, images, controls and sections propo',
    'Make hierarchy clear so headings, primary acti',
    'Provide readable contrast for text, controls a',
    'Give equivalent components consistent type, si',
    'Prevent text overlapping, clipping or overflow',
    'Preserve image proportions, crop thoughtfully',
    'Use enough white space to separate sections wi',
    'Keep typography readable and consistent, with',
    'Inspect the finished page and fix awkward wrap',
    'Support keyboard navigation, visible focus sta',
    'Make forms usable with clear labels and helpfu',
    'Keep motion subtle and purposeful, not decorat',
    'On small screens the order is the page menu at',
    'Accessibility (Non-Negotiable)',
    'Focus indicators: Visible focus ring on all in',
    'Skip to content: Link at top of page for keybo',
    'Semantic HTML: Use `<main>`, `<nav>`, `<articl',
    'ARIA labels: On icon-only buttons, decorative',
    'Form labels: Every input must have an associat',
    'Error messages: Use `role="alert"` with `aria-',
    'Color alone: Never convey information through',
    'Common Anti-Patterns (Never Do These)',
    "A card preview inside an article's layout, in",
    'Empty sections with no content \u2014 hide them ent',
    'Text that disappears in dark/light mode \u2014 alwa',
    'Huge whitespace gaps between header and conten',
    'Tiny, hard-to-tap buttons on mobile',
    'Text overflowing its container at any viewport',
    'Images with wrong aspect ratio (stretched or s',
    'Inconsistent border radius (mixing rounded-lg,',
    'Multiple font families on the same page',
    'Raw unstyled HTML elements (links without hove',
    'Content that requires horizontal scrolling',
    'Orphaned single words on their own line in hea',
    'Centered multi-paragraph text blocks \u2014 left-al',
  ],
  'ui-ux-foundations.md': [
    'Spacing System',
    'Consistent spacing creates visual rhythm. Use',
    'Section spacing: `py-16 md:py-20 lg:py-24` bet',
    'Content gaps: `gap-6 md:gap-8` for grid/flex l',
    'Element spacing: `space-y-4` or `space-y-6` fo',
    'Container padding: `px-4 sm:px-6 lg:px-8` for',
    'Card padding: `p-6 md:p-8` for card interiors',
    'Never use arbitrary spacing values \u2014 stick to',
    'Spacing between sections should be generous \u2014',
    'Related elements have tighter spacing; unrelat',
    'The gap between a heading and its content shou',
    'Color and Contrast',
    'WCAG AA minimum contrast ratios are mandatory:',
    'Normal text (< 18px): 4.5:1 contrast ratio aga',
    'Large text (>= 18px bold or >= 24px): 3:1 cont',
    'UI components and icons: 3:1 against adjacent',
    '`text-foreground` on `bg-background` \u2014 primary',
    '`text-muted-foreground` on `bg-background` \u2014 s',
    '`text-foreground` on `bg-surface` \u2014 cards and',
    'Never place `text-muted-foreground` on `bg-sur',
    '`text-primary-foreground` on `bg-primary-fill`',
    'Dark mode is not optional \u2014 every color combin',
    'If text is invisible or hard to read in ANY th',
    'Testing contrast:',
    'Use Playwright (the Playwright MCP server, or',
    'Visually inspect every text element against it',
    'When in doubt, increase contrast \u2014 readability',
    'Typography',
    'Font family: Poppins (already loaded through `',
    'Body text: `text-base` (16px) minimum \u2014 never',
    'Line height: `leading-relaxed` (1.625) for bod',
    'Max line width: `max-w-prose` (65ch) for long-',
    'Letter spacing: Default for body, `tracking-ti',
    'Performance',
    'Core Web Vitals targets: LCP < 2.5s, FID < 100',
    'Images: Always use `next/image` with proper si',
    'Fonts: Poppins is loaded via `next/font` with',
    'CSS: Tailwind purges unused styles. Never add',
    'JavaScript: Minimize client-side JS. Default t',
  ],
  'ui-ux-components.md': [
    'Card Design',
    'Cards are the primary content container patter',
    '([cards and layout note](../../src/platform/ui',
    'choice, 2026-10-26, Claude Code session, recor',
    'Variants: `elevated` (`bg-card`, `border borde',
    '`outline` (`bg-background` with the border) fo',
    'for panels inside a page; `tinted` (`bg-primar',
    '`danger` and `neutral` (a tinted border and fi',
    'of a decision fork (#517), always paired with',
    'Shadow only on `elevated`: the other variants',
    'because shadows barely show in dark mode',
    'Border radius: `rounded-2xl` for every card va',
    'cards move to it), `rounded-xl` for smaller el',
    'Hover state: one for every interactive card, t',
    '`hover:shadow-md motion-safe:hover:-translate-',
    "isn't a link doesn't lift",
    "Padding: the `Card`'s `padding`: `md` (`p-6`)",
    'cards, `sm` (`p-4`) only for compact cards (a',
    'starts with a full-bleed image (`CardBody` pad',
    'Image in card: Full-bleed at top with `rounded',
    'Button Design',
    'Three tiers of visual importance:',
    'Primary CTA: `bg-primary-fill text-primary-for',
    'Secondary CTA: `border border-primary text-pri',
    'Tertiary/Ghost: `text-primary font-semibold ho',
    'Only one primary CTA per visible screen area',
    'Buttons must have minimum touch target of 44x4',
    'Always include hover and focus states',
    'Icon + text buttons: icon on the left, `gap-2`',
    'Animation and Transitions',
    'Hover transitions: `transition-all duration-20',
    'No jarring animations: Subtle transforms only',
    'Reduced motion: Respect `prefers-reduced-motio',
    'Page transitions: Not needed \u2014 Next.js App Rou',
    'Loading states: Use skeleton screens (pulsing',
  ],
  'ui-ux-layout.md': [
    'Text Alignment and Layout Balance',
    'Default to left-aligned text for content secti',
    'When centering works (short, punchy, symmetric',
    'Hero headlines (single sentence, under ~10 wor',
    'CTA banners with a single sentence + buttons',
    'Stat numbers and their labels',
    'Footer taglines',
    'Empty states and loading messages',
    'When centering looks cheap (never do this):',
    'Multi-paragraph content sections (About, descr',
    'Card grids or lists',
    'Navigation menus',
    'Form layouts',
    'Long-form body copy (multi-sentence or multi-p',
    'What to do instead of centering content sectio',
    'Left-align the text with `max-w-prose` for com',
    'Add visual weight to the right side: an image,',
    'Use the natural left-to-right reading flow \u2014 t',
    'Let whitespace on the right breathe rather tha',
    'For two-element layouts: text left (60-65% wid',
    'The goal is visual balance, not centered text.',
    'Image Treatment',
    'Hero images: Full-bleed with gradient overlay',
    'Section images: `rounded-2xl overflow-hidden s',
    'Card thumbnails: Consistent aspect ratio (`asp',
    'All images: Must have meaningful `alt` text. U',
    'Missing images: Show a styled placeholder \u2014 ne',
    'Section Patterns',
    'Hero Sections',
    'A compact hero for the home page, laid out fro',
    'Background image with dark gradient overlay (`',
    '`text-on-image` on a `scrim` overlay for maxim',
    'Clear CTA buttons at the bottom of the hero co',
    'Feature/Stats Strips',
    'Full-width colored background (`bg-primary-fil',
    '3-4 items in a horizontal row (responsive: sta',
    'Short, punchy text \u2014 numbers or 2-3 word label',
    'Content Sections',
    'Alternating backgrounds (`bg-background` and `',
    'Two-column layouts on desktop, single column o',
    'Each section has: eyebrow label, heading, body',
    'CTA Banners',
    'Full-width with `bg-primary` or gradient backg',
    'Centered text with 1-2 CTA buttons',
    'Used between major sections to drive engagemen',
    'Navigation',
    'Header: Fixed/sticky, clean, minimal. Logo lef',
    'Mobile nav: Full-screen overlay or slide-in dr',
    'Active state: Current page link has `text-prim',
    'Footer: Organized in 3-4 columns, includes all',
    'Breadcrumbs: On all inner pages, small and uno',
  ],
}

const POST_CARD = 'src/modules/news/ui/PostCard.tsx'
const DOMAIN = 'src/modules/news/domain/scope.ts'
const THEME_CSS = 'src/themes/default/theme.css'
const KIT_BUTTON = 'src/platform/ui/Button.tsx'
const PAGE = 'src/app/(frontend)/page.tsx'

/** The work that needs each home, and work that must not pay for it. */
const WORK = {
  'ui-ux-design.md': {
    loads: [POST_CARD, THEME_CSS, KIT_BUTTON, PAGE, 'src/platform/theme/tokens.ts'],
    skips: ['scripts/a.mjs', 'ops/backup.sh', DOMAIN],
  },
  'ui-ux-foundations.md': {
    loads: [
      THEME_CSS,
      'src/app/(frontend)/globals.css',
      'src/platform/theme/tokens.ts',
      'src/platform/ui/Text.tsx',
      'src/platform/ui/Section.tsx',
    ],
    skips: [POST_CARD, KIT_BUTTON, PAGE, DOMAIN, 'scripts/a.mjs'],
  },
  'ui-ux-components.md': {
    loads: [
      KIT_BUTTON,
      'src/platform/ui/Card.tsx',
      POST_CARD,
      'src/modules/site/ui/SiteHeader.tsx',
      'src/platform/richtext/RichText.tsx',
    ],
    skips: [THEME_CSS, PAGE, DOMAIN, 'scripts/a.mjs'],
  },
  'ui-ux-layout.md': {
    loads: [
      PAGE,
      'src/app/(frontend)/layout.tsx',
      'src/modules/site/ui/SiteHeader.tsx',
      'src/modules/site/ui/SiteFooter.tsx',
      'src/platform/ui/Section.tsx',
      'src/platform/ui/Breadcrumbs.tsx',
      'src/platform/ui/Media.tsx',
    ],
    skips: [POST_CARD, KIT_BUTTON, THEME_CSS, DOMAIN, 'scripts/a.mjs'],
  },
}

/** Tokens loaded beyond the first layer, measured on `main` before the split, and today's ceiling. */
const TYPICAL = [
  ['a UI kit component', KIT_BUTTON, 20602, 19300],
  ['a module UI file', POST_CARD, 19194, 17900],
  ['a page', PAGE, 21139, 20200],
  ['a stylesheet', THEME_CSS, 17685, 16500],
  ['the rich-text renderer', 'src/platform/richtext/RichText.tsx', 24661, 23400],
  ['a domain file', DOMAIN, 10728, 10728],
]

const built = buildRules(root)
const ruleFor = (home) => `${GENERATED_DIR}/${ruleName(`${GUIDELINES}/${home}`)}`
const isLoadedFor = (home, file) =>
  loadedFor(built.rules, file).some(({ rule }) => rule === ruleFor(home))

const MOVED = Object.entries(INSTRUCTIONS).flatMap(([home, phrases]) =>
  phrases.map((phrase) => ({ home, phrase })),
)

describe('every line of the old UI/UX design guideline still has a home that says it', () => {
  it.each(MOVED)('$home: $phrase', ({ home, phrase }) => {
    expect(read(`${GUIDELINES}/${home}`)).toContain(phrase)
  })

  it('keeps the moved instructions out of the entry that loads for all UI work', () => {
    // The rules, not the index that names each part
    const entry = read(`${GUIDELINES}/ui-ux-design.md`).split('## Design Philosophy')[1]
    for (const { home, phrase } of MOVED.filter(({ home: h }) => h !== 'ui-ux-design.md')) {
      expect(entry, `${home}: ${phrase}`).not.toContain(phrase)
    }
  })

  it('holds each part under the 250-line file limit', () => {
    for (const home of Object.keys(INSTRUCTIONS)) {
      const lines = fs.readFileSync(path.join(root, GUIDELINES, home), 'utf8').split('\n').length
      expect(lines, home).toBeLessThan(250)
    }
  })

  it('has an entry that says what each part holds and links to it', () => {
    const entry = read(`${GUIDELINES}/ui-ux-design.md`)
    for (const home of Object.keys(INSTRUCTIONS).filter((h) => h !== 'ui-ux-design.md')) {
      expect(entry, home).toContain(`](${home})`)
    }
  })

  it('keeps the anchors other documents link to', () => {
    expect(read(`${GUIDELINES}/ui-ux-design.md`)).toContain('## Symmetry and Alignment')
    expect(read(`${GUIDELINES}/ui-ux-components.md`)).toContain('## Card Design')
  })
})

describe('the load trigger matches the work that needs each part', () => {
  it('builds a rule for every part, from the load map', () => {
    expect(built.problems).toEqual([])
    for (const home of Object.keys(WORK)) expect(built.rules.has(ruleFor(home)), home).toBe(true)
  })

  const cases = Object.entries(WORK).flatMap(([home, { loads, skips }]) => [
    ...loads.map((file) => [home, file, true]),
    ...skips.map((file) => [home, file, false]),
  ])
  it.each(cases)('%s for %s: loads %s', (home, file, expected) => {
    expect(isLoadedFor(home, file)).toBe(expected)
  })
})

describe('a typical edit loads less than before the split', () => {
  it.each(TYPICAL)('%s loads under the ceiling', (_, file, before, max) => {
    const total = loadedFor(built.rules, file).reduce((sum, { tokens }) => sum + tokens, 0)
    expect(total).toBeLessThanOrEqual(max)
    expect(total).toBeLessThanOrEqual(before)
  })

  it('loads the entry and at most two parts of the design guideline for a UI edit', () => {
    const design = loadedFor(built.rules, POST_CARD).filter(({ rule }) => rule.includes('--ui-ux'))
    expect(design.map(({ rule }) => rule).sort()).toEqual(
      [ruleFor('ui-ux-design.md'), ruleFor('ui-ux-components.md')].sort(),
    )
    expect(design.find(({ rule }) => rule === ruleFor('ui-ux-design.md')).tokens).toBeLessThan(1600)
  })
})

describe('every file a part names loads that part', () => {
  const tracked = execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8' })
    .split('\n')
    .filter(Boolean)
  it.each(Object.keys(WORK))('%s', (home) => {
    const text = fs.readFileSync(path.join(root, GUIDELINES, home), 'utf8')
    const missed = namedFiles(text, tracked).filter((file) => !isLoadedFor(home, file))
    expect(missed).toEqual([])
  })
})
