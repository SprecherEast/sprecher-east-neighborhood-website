/**
 * Proof that splitting the components-and-content guideline lost nothing and loads less (#1616, part of #1590
 * and #1553): every line of the old `components-and-content.md` is listed by a phrase with its new home, the rule
 * built for each home loads for the files its task touches and not for others, and a typical edit
 * loads no more than it did. The baseline numbers were measured with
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
const ENTRY = 'components-and-content.md'
// Whitespace and bold markers collapsed, so a phrase matches across a line break
const read = (file) =>
  fs.readFileSync(path.join(root, file), 'utf8').replace(/\*\*/g, '').replace(/\s+/g, ' ')

/** Each line of the old `components-and-content.md` by a phrase, under the file that holds it now. */
const INSTRUCTIONS = {
  'components-and-content-forms.md': [
    'Form Components',
    "All forms must use the UI kit's primitives \u2014 n",
    'Field: `src/platform/ui/Field.client.tsx` \u2014 th',
    'Form: `src/platform/ui/Form.client.tsx` \u2014 reac',
    'Button: `src/platform/ui/Button.tsx` \u2014 CVA var',
    'For feedback messages (errors, success), use `',
    '// Error: announced at once (role="alert")',
    '<Alert tone="error">Something went wrong. Plea',
    '// Success: announced politely (role="status")',
    '<Alert tone="success">Thanks, your message was',
    'Clear stale feedback on input change: After a',
    'Client-side hooks in persistent layouts must r',
  ],
  'components-and-content-site-content.md': [
    'Nav Links',
    'When creating navigation links (header, footer',
    "Prefer `type: 'reference'` with `reference: {",
    "Use `type: 'custom'` with `url: '/path'` only",
    'Reference links auto-update if the page slug c',
    'Content Quality',
    'Brand name is always "Sprecher East" \u2014 never "',
    'Always be transparent about AI assistance \u2014 th',
    'No real PII in source code or seed data \u2014 use',
    'Content tone: friendly, direct, community-focu',
    'Seed Data Rules',
    'No weak passwords: Use `process.env.SEED_PASSW',
    'No real email addresses: All seed emails use `',
    "Set `_status: 'published'`: Required for all d",
    'Use `context: { disableRevalidate: true }`: Pr',
    "Meta titles are page names only: e.g., `'Home'",
  ],
  'components-and-content.md': [
    'Reusable Components and Content Quality',
    'Patterns for using existing components and mai',
    'Before Creating Components',
    'Check `src/platform/ui/` and `src/platform/ric',
    'Prefer Payload layout builder blocks (configs',
    "Use the UI kit's primitives from `src/platform",
    'Shared components: use, configure or split',
    "The owner's standing rule (2026-11-06, text se",
    'on #759): shared components are used everywher',
    'make them do everything.',
    'Use it. Where a shared component covers the ne',
    'hand-built copy found in a file you touch is m',
    "Configure it. When it doesn't quite fit, give",
    'compound part ([`vercel-composition-patterns`]',
    'never a local copy or a wrapper that overrides',
    'Split before it bloats. Stop configuring and c',
    'would turn it into a do-everything component.',
    'options only one caller uses that change its s',
    'render different markup or roles, a file outgr',
    '`src/platform/ui/`, may compose the old one, a',
    '([guard rail 5](guard-rails.md#the-rules)).',
    'Which of these applies is a routine technical',
    'Key Reusable Components',
    "Each shared component's behavior and rules are",
    'the [knowledge index](../knowledge/index.md).',
    '[reference](../reference/components/README.md)',
    'component are in [`docs/ui/component-set.md`](',
    '`src/platform/ui/`. This table names only the',
    '| Component | Path | Usage |',
    '| ---------- | -------------------------------',
    '| LinkButton | `src/platform/ui/CMSLink.tsx` |',
    '| Media | `src/platform/ui/Media.tsx` | Image/',
    '| RichText | `src/platform/richtext/RichText.t',
    '| PostGrid | `src/modules/news/ui/PostGrid.tsx',
    '| Card | `src/platform/ui/Card.tsx` | The one',
    '| Button | `src/platform/ui/Button.tsx` | The',
    '| JsonLd | `src/platform/ui/JsonLd.tsx` | Safe',
    'Use `lucide-react` for all icons. Never write',
    "import { Menu, X, Search } from 'lucide-react'",
    'Code Hygiene',
    'Remove unused parameters from types and functi',
    'Type component props with plain types (the mod',
    'Type seed data returns with `RequiredDataFromC',
    'Import types with `import type` to avoid bundl',
    'Messages',
    'What a resident reads after an action (sent, f',
    '`src/platform/lib/messages/` ([decision 0017](',
    'not inline. Write whole sentences in the [bran',
    'anything that varies. Never type a time: use `',
    'rule (2026-11-01, recorded on #551): messages',
  ],
}

/** The work that needs each home, and work that must not pay for it. */
const WORK = {
  'components-and-content.md': {
    loads: [
      'src/platform/ui/Button.tsx',
      'src/modules/news/ui/PostCard.tsx',
      'src/platform/lib/messages/index.ts',
      'src/endpoints/seed/home.ts',
      'src/app/(frontend)/page.tsx',
      'src/platform/richtext/RichText.tsx',
    ],
    skips: [
      'src/modules/news/domain/scope.ts',
      'scripts/a.mjs',
      'src/themes/default/theme.css',
      'src/proxy.ts',
    ],
  },
  'components-and-content-forms.md': {
    loads: [
      'src/modules/accounts/ui/SignInForm.client.tsx',
      'src/modules/contact/ui/FormBlock.client.tsx',
      'src/platform/ui/Field.client.tsx',
      'src/platform/ui/Form.client.tsx',
      'src/platform/ui/Alert.tsx',
      'src/platform/ui/Button.tsx',
    ],
    skips: [
      'src/modules/news/ui/PostCard.tsx',
      'src/endpoints/seed/home.ts',
      'src/modules/news/domain/scope.ts',
      'src/app/(frontend)/page.tsx',
    ],
  },
  'components-and-content-site-content.md': {
    loads: ['src/endpoints/seed/home.ts', 'src/modules/site/ui/SiteHeader.tsx'],
    skips: [
      'src/modules/news/ui/PostCard.tsx',
      'src/platform/ui/Button.tsx',
      'src/platform/lib/messages/index.ts',
      'src/modules/news/domain/scope.ts',
      'src/app/(frontend)/page.tsx',
    ],
  },
}

/** Tokens loaded beyond the first layer, measured on `main` before the split, and today's ceiling. */
const TYPICAL = [
  ['a UI kit component', 'src/platform/ui/Card.tsx', 19779, 19200],
  ['the button component', 'src/platform/ui/Button.tsx', 20602, 20600],
  ['a module UI file', 'src/modules/news/ui/PostCard.tsx', 19194, 18600],
  ['a form file', 'src/modules/accounts/ui/SignInForm.client.tsx', 28268, 28268],
  ['seed data', 'src/endpoints/seed/home.ts', 23093, 22910],
  ['the message catalog', 'src/platform/lib/messages/index.ts', 17523, 16910],
  ['a page', 'src/app/(frontend)/page.tsx', 21139, 20530],
  ['the site header', 'src/modules/site/ui/SiteHeader.tsx', 19058, 18900],
]

const built = buildRules(root)
const ruleFor = (home) => `${GENERATED_DIR}/${ruleName(`${GUIDELINES}/${home}`)}`
const isLoadedFor = (home, file) =>
  loadedFor(built.rules, file).some(({ rule }) => rule === ruleFor(home))

const MOVED = Object.entries(INSTRUCTIONS).flatMap(([home, phrases]) =>
  phrases.map((phrase) => ({ home, phrase })),
)

describe('every line of the old components-and-content guideline still has a home that says it', () => {
  it.each(MOVED)('$home: $phrase', ({ home, phrase }) => {
    expect(read(`${GUIDELINES}/${home}`)).toContain(phrase)
  })

  it('keeps the moved instructions out of the entry that loads for all of its work', () => {
    // The rules, not the index that names each part
    const entry = read(`${GUIDELINES}/${ENTRY}`).split('## Before Creating Components')[1]
    for (const { home, phrase } of MOVED.filter(({ home: h }) => h !== ENTRY)) {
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
    const entry = read(`${GUIDELINES}/${ENTRY}`)
    for (const home of Object.keys(INSTRUCTIONS).filter((h) => h !== ENTRY)) {
      expect(entry, home).toContain(`](${home})`)
    }
  })

  it('keeps the anchors other documents link to', () => {
    for (const [file, heading] of [
      ['components-and-content.md', '## Shared components: use, configure or split'],
      ['components-and-content-forms.md', '## Form Components'],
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

describe('a typical edit loads no more than before the split', () => {
  it.each(TYPICAL)('%s loads under the ceiling', (_, file, before, max) => {
    const total = loadedFor(built.rules, file).reduce((sum, { tokens }) => sum + tokens, 0)
    expect(total).toBeLessThanOrEqual(max)
    expect(total).toBeLessThanOrEqual(before)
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
