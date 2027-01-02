/**
 * Proof that splitting the Next.js and Tailwind guideline lost nothing and loads less (#1614, part of #1590
 * and #1553): every line of the old `nextjs-tailwind.md` is listed by a phrase with its new home, the rule
 * built for each home loads for the files its task touches and not for others, and a typical edit
 * loads no more than it did. The baseline numbers were measured with
 * `npm run agent-context -- --for <file>` on `main` before the split.
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { globToRegExp, loadedFor } from './agent-context.mjs'
import { namedFiles, withinRuleLimit } from './agent-context.testkit.mjs'
import { parseFrontmatter } from './frontmatter.mjs'
import { GENERATED_DIR, buildRules, ruleName } from './agent-context-rules.mjs'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const GUIDELINES = 'docs/guidelines'
const ENTRY = 'nextjs-tailwind.md'
// Whitespace and bold markers collapsed, so a phrase matches across a line break
const read = (file) =>
  fs.readFileSync(path.join(root, file), 'utf8').replace(/\*\*/g, '').replace(/\s+/g, ' ')

/** Each line of the old `nextjs-tailwind.md` by a phrase, under the file that holds it now. */
const INSTRUCTIONS = {
  'nextjs-tailwind-routes.md': [
    'CMS Page Routes',
    'The `src/app/(frontend)/[slug]/page.tsx` patte',
    '`generateStaticParams()` \u2014 lists all pages (`l',
    "`Page` component \u2014 resolves slug (default `'ho",
    '`generateMetadata()` \u2014 calls `generateMeta({ d',
    'All page queries use `cache()` from React to d',
    'Custom Collection Routes',
    'For non-CMS pages like `/posts`, `/events`, `/',
    "export const dynamic = 'force-static'",
    'export const revalidate = 600',
    "Fetch data through the owning module's use cas",
    'Metadata and SEO',
    'IMPORTANT: The root layout (`src/app/(frontend',
    'Never append brand name in `generateMeta()`, p',
    "Set `meta.title` to the page name only: `'Home",
    'The layout template handles branding \u2014 setting',
    'Use `generateMeta()` from `src/platform/seo/ge',
    "For custom routes, return `{ title: 'Page Name",
    'When writing fallback strings with template li',
    'The SEO plugin `generateTitle` (`src/platf',
    'Use React `cache()` to deduplicate server-side',
    'Pages refresh on save through the Content chan',
    'Never call Route Handlers from Server Componen',
    'For site URL, use the shared `getServerSideURL',
    'Static pages use `revalidate = 600` (10 minute',
  ],
  'nextjs-tailwind-dates.md': [
    'Dates and Timezone',
    'The site timezone is configured via `SITE_TIME',
    'All date comparisons (e.g., "upcoming" vs "pas',
    'Use `startOfToday()` from `src/platform/lib/ti',
    'Use `SITE_TIMEZONE` from `src/platform/lib/tim',
    'Day-only dates vs datetimes: Payload stores da',
    '`formatDateTime()` and `formatDateShort()` in',
    '`startOfToday()` converts the current site-loc',
  ],
  'nextjs-tailwind.md': [
    'Next.js 16 and Tailwind CSS v4 Patterns',
    'Technical patterns for Next.js App Router page',
    'Server vs Client Components',
    'Default to Server Components (no directive nee',
    "Push `'use client'` to leaf components that ne",
    'Use children-as-props pattern to keep parents',
    'Never import server-only code (Payload, fs, cr',
    'Styling Rules',
    'IMPORTANT: Never use inline CSS (`style={}`) o',
    'Use semantic token classes: `bg-primary`, `tex',
    'Token names are listed in `src/platform/theme/',
    'On photos use `text-on-image` and `scrim` over',
    "Dark mode uses `[data-theme='dark']` selector",
    'Container: use the `container` class (max-widt',
    'Sizes the whole site shares (the article readi',
    'Chart colours are `chart-1` to `chart-6` (`bg-',
    'Font: Poppins, defined once in `src/platform/t',
    'Design Tokens',
    'Each token is named in `src/platform/theme/tok',
    '`src/themes/default/theme.css`: that file is t',
    'through the Tailwind classes `src/platform/the',
    '`text-muted-foreground`). How the pieces fit i',
    '[theme note](../../src/platform/theme/README.m',
    'Use `next/image` for all images \u2014 never raw `<',
    "Set `firstScreen` on the first screen's larges",
    'Below-fold images use default lazy loading',
    'Payload Media component (`src/platform/ui/Medi',
    'Responsive Design \u2014 6-Viewport Testing',
    'Changes that affect rendering (CSS, Tailwind c',
    'Test viewports (min + max of each breakpoint r',
    '| # | Name | Width | Represents |',
    '| --- | --------- | ------ | -----------------',
    '| 1 | Mobile S | 320px | iPhone SE, smallest p',
    '| 2 | Mobile L | 430px | iPhone 15 Pro Max, la',
    '| 3 | Tablet S | 768px | iPad Mini, small tabl',
    '| 4 | Tablet L | 1024px | iPad Pro 11", large',
    '| 5 | Desktop S | 1280px | Laptops, small moni',
    '| 6 | Desktop L | 1920px | Full HD monitors |',
    'Tailwind breakpoints (for reference):',
    '`sm: 640px` \u2014 mobile \u2192 tablet transition',
    '`md: 768px` \u2014 tablet starts',
    '`lg: 960px` \u2014 desktop starts (a phone\'s "deskt',
    '`xl: 1280px` \u2014 wide desktop',
    '`2xl: 1536px` \u2014 ultrawide',
    'Responsive CSS rules:',
    'Mobile-first: base styles are for 320px, then',
    'Never hardcode pixel widths on content element',
    'Test text wrapping at 320px \u2014 long titles and',
    'Images must be `w-full` or responsive within t',
    'Touch targets (buttons, links) must be at leas',
    'Horizontal scrolling on any page at any viewpo',
    'Use `container` class for consistent max-width',
    'Workflow:',
    'Make the UI/UX change',
    'Start dev server if not running (`npm run dev`',
    'Screenshot affected pages at all 6 viewports w',
    'Inspect each screenshot \u2014 check alignment, spa',
    'Fix any issues found',
    'Re-screenshot to verify fixes',
    'Only commit when all 6 viewports look correct',
  ],
}

/** The work that needs each home, and work that must not pay for it. */
const WORK = {
  'nextjs-tailwind.md': {
    loads: [
      'src/modules/news/ui/PostCard.tsx',
      'src/platform/ui/Button.tsx',
      'src/themes/default/theme.css',
      'src/platform/theme/tokens.ts',
      'src/app/(frontend)/page.tsx',
      'src/app/(frontend)/globals.css',
      'src/platform/ui/layoutSizes.ts',
      '.storybook/fonts.css',
      'src/platform/theme/fonts.ts',
      'eslint.theme.config.mjs',
      'src/platform/lib/chart/spec.ts',
      'src/platform/lib/chart/breakdown.ts',
      'src/platform/ui/cn.ts',
      'src/platform/lib/emailLayout.ts',
      'src/platform/lib/getMediaUrl.ts',
      'src/platform/lib/focalPoint.ts',
      'src/platform/lib/bandBackdrop.ts',
    ],
    skips: [
      'src/modules/news/domain/scope.ts',
      'scripts/a.mjs',
      'src/proxy.ts',
      'src/platform/seo/generateMeta.ts',
      // Types and exports that only name an image: the image rules do not govern them
      'src/platform/lib/content.ts',
      'src/platform/lib/index.ts',
    ],
  },
  'nextjs-tailwind-routes.md': {
    loads: [
      'src/app/(frontend)/page.tsx',
      'src/app/(frontend)/[slug]/page.tsx',
      'src/app/(frontend)/layout.tsx',
      'src/platform/seo/generateMeta.ts',
      'src/platform/lib/getURL.ts',
      'src/platform/payload/expireCacheTag.ts',
      'src/proxy.ts',
      'src/payload.config.ts',
      'src/modules/news/server.ts',
      'src/modules/news/data/posts.ts',
      'next.config.js',
      'src/platform/analytics/UmamiScript.tsx',
      'src/platform/richtext/BannerBlock.tsx',
      'src/platform/ui/Breadcrumbs.tsx',
    ],
    skips: [
      'src/modules/news/ui/PostCard.tsx',
      'src/platform/ui/Button.tsx',
      'src/themes/default/theme.css',
      'src/modules/news/domain/scope.ts',
      'scripts/a.mjs',
    ],
  },
  'nextjs-tailwind-dates.md': {
    loads: [
      'src/modules/events/application/findEventsThisWeek.ts',
      'src/modules/events/domain/thisWeek.ts',
      'src/modules/roadmap/domain/stats.ts',
      'src/platform/ui/HeatCell.tsx',
      'src/platform/lib/timezone.ts',
      'src/platform/lib/formatDateTime.ts',
      'src/app/(frontend)/events/page.tsx',
      'src/app/(frontend)/events/[slug]/page.tsx',
      'src/modules/events/ui/EventCard.tsx',
      'src/platform/ui/DateTime.tsx',
      'src/platform/richtext/editorial/TimelineList.client.tsx',
    ],
    skips: [
      'src/modules/news/ui/PostCard.tsx',
      'src/platform/ui/Button.tsx',
      'src/themes/default/theme.css',
      'src/modules/news/domain/scope.ts',
      'src/app/(frontend)/page.tsx',
      'src/proxy.ts',
      'scripts/a.mjs',
    ],
  },
}

/**
 * The size of the whole guideline before the split, in tokens as `agent-context --for` counts it
 * (one rule that loaded for every file it matched). A typical edit must never load more of the
 * Next.js and Tailwind rules than this, within the headroom below.
 */
const WHOLE_GUIDELINE_TOKENS = 2722
/** Real room above the whole guideline, so a small edit to these files is not a failure. */
const HEADROOM = 1.1
/**
 * Typical edits. The test measures only this guideline's own rules loaded for the file (the entry and
 * the parts that match it), never the other guidelines and notes the file loads, so growth elsewhere
 * on `main` cannot fail it. The measured numbers for the review are in the pull request description.
 */
const TYPICAL = [
  ['a UI kit component', 'src/platform/ui/Button.tsx'],
  ['a module UI file', 'src/modules/news/ui/PostCard.tsx'],
  ['a page', 'src/app/(frontend)/page.tsx'],
  ['a stylesheet', 'src/themes/default/theme.css'],
  ['a shared helper', 'src/platform/lib/getURL.ts'],
  ['the SEO helper', 'src/platform/seo/generateMeta.ts'],
  ['the proxy', 'src/proxy.ts'],
  ['a domain file', 'src/modules/news/domain/scope.ts'],
]

const built = buildRules(root)
const ruleFor = (home) => `${GENERATED_DIR}/${ruleName(`${GUIDELINES}/${home}`)}`
// Each rule's globs compiled once: the old-versus-new audit asks about every tracked file
const matchers = new Map(
  [...built.rules].map(([rule, text]) => [
    rule,
    (parseFrontmatter(text).paths ?? []).map((glob) => globToRegExp(glob)),
  ]),
)
const isLoadedFor = (home, file) =>
  (matchers.get(ruleFor(home)) ?? []).some((pattern) => pattern.test(file))

const MOVED = Object.entries(INSTRUCTIONS).flatMap(([home, phrases]) =>
  phrases.map((phrase) => ({ home, phrase })),
)

describe('every line of the old Next.js and Tailwind guideline still has a home that says it', () => {
  it.each(MOVED)('$home: $phrase', ({ home, phrase }) => {
    expect(read(`${GUIDELINES}/${home}`)).toContain(phrase)
  })

  it('keeps the moved instructions out of the entry that loads for all of its work', () => {
    // The rules, not the index that names each part
    const entry = read(`${GUIDELINES}/${ENTRY}`).split('## Server vs Client Components')[1]
    for (const { home, phrase } of MOVED.filter(({ home: h }) => h !== ENTRY)) {
      expect(entry, `${home}: ${phrase}`).not.toContain(phrase)
    }
  })

  it('holds each part within the size a rule that loads on demand may have', () => {
    for (const home of Object.keys(INSTRUCTIONS)) {
      const text = fs.readFileSync(path.join(root, GUIDELINES, home), 'utf8')
      expect(withinRuleLimit(text), home).toBe(true)
    }
  })

  it('has an entry that says what each part holds and links to it', () => {
    const entry = read(`${GUIDELINES}/${ENTRY}`)
    for (const home of Object.keys(INSTRUCTIONS).filter((h) => h !== ENTRY)) {
      expect(entry, home).toContain(`](${home})`)
    }
  })

  it('keeps the anchors other documents link to', () => {
    for (const [file, heading] of [
      ['nextjs-tailwind.md', '## Design Tokens'],
      ['nextjs-tailwind.md', '## Responsive Design \u2014 6-Viewport Testing'],
      ['nextjs-tailwind-routes.md', '## Metadata and SEO'],
    ]) {
      expect(read(`${GUIDELINES}/${file}`), heading).toContain(heading)
    }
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

describe('a typical edit loads no more Next.js and Tailwind rules than the whole guideline did', () => {
  const guidelineTokens = (file) =>
    loadedFor(built.rules, file)
      .filter(({ rule }) => Object.keys(WORK).some((home) => rule === ruleFor(home)))
      .reduce((sum, { tokens }) => sum + tokens, 0)

  it.each(TYPICAL)('%s', (_, file) => {
    expect(guidelineTokens(file)).toBeLessThanOrEqual(WHOLE_GUIDELINE_TOKENS * HEADROOM)
  })

  it('still saves for a shared helper and the SEO helper: they skip the styling rules', () => {
    for (const file of ['src/platform/lib/getURL.ts', 'src/platform/seo/generateMeta.ts']) {
      expect(guidelineTokens(file), file).toBeLessThan(WHOLE_GUIDELINE_TOKENS)
    }
  })
})

/** The globs the whole guideline loaded for before the split (#1614), and what in a file's text says which part governs it. */
const OLD_GLOBS = [
  'src/app/**',
  'src/**/*.tsx',
  'src/**/*.css',
  'src/themes/**',
  'src/platform/theme/**',
  'src/platform/seo/**',
  'src/platform/lib/**',
  'src/proxy.ts',
  'next.config.*',
]
const GOVERNED_BY = {
  'nextjs-tailwind-routes.md':
    /generateMetadata|generateMeta\b|revalidate(Path|Tag)?\b|expireCacheTag|getServerSideURL|force-static|\bcache\(|title\.template|generateStaticParams/,
  'nextjs-tailwind-dates.md':
    /startOfToday|SITE_TIMEZONE|formatDateTime|formatDateShort|timezone|timeZone|toLocale(Date|Time)/,
  'nextjs-tailwind.md':
    /tailwind|twMerge|--font-poppins|\bchart-(\d|warm|ramp)|READING_WIDTH|PAGE_MIN_HEIGHT|PAGE_SHELL|HERO_|next\/image|text-on-image|data-theme|\bscrim\b|object-(position|cover)|focal point/,
}

describe('every file the whole guideline loaded for still loads the part that governs it', () => {
  const tracked = execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8' })
    .split('\n')
    .filter(Boolean)
  const wasLoaded = tracked.filter(
    (file) => !file.endsWith('.md') && OLD_GLOBS.some((glob) => globToRegExp(glob).test(file)),
  )

  it('loads at least one part of the guideline, as it did before', () => {
    const none = wasLoaded.filter(
      (file) => !Object.keys(WORK).some((home) => isLoadedFor(home, file)),
    )
    expect(none).toEqual([])
  })

  it('loads the part that governs it, by what the file says', () => {
    const gaps = []
    for (const file of wasLoaded) {
      const text = fs.readFileSync(path.join(root, file), 'utf8')
      for (const [home, pattern] of Object.entries(GOVERNED_BY)) {
        if (pattern.test(text) && !isLoadedFor(home, file)) gaps.push(`${home}: ${file}`)
      }
    }
    expect(gaps).toEqual([])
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
