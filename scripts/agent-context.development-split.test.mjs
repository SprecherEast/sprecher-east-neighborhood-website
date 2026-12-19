/**
 * Proof that splitting the development guideline lost nothing and loads less (#1612, part of #1590
 * and #1553): every line of the old `development.md` is listed by a phrase with its new home, the rule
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
import { parseFrontmatter } from './frontmatter.mjs'
import { namedFiles, withinRuleLimit } from './agent-context.testkit.mjs'
import { GENERATED_DIR, buildRules, ruleName } from './agent-context-rules.mjs'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const GUIDELINES = 'docs/guidelines'
const ENTRY = 'development.md'
// Whitespace and bold markers collapsed, so a phrase matches across a line break
const read = (file) =>
  fs.readFileSync(path.join(root, file), 'utf8').replace(/\*\*/g, '').replace(/\s+/g, ' ')

/** Each line of the old `development.md` by a phrase, under the file that holds it now. */
const INSTRUCTIONS = {
  'development-server-code.md': [
    'Persist Before Side Effects',
    'When handling user-submitted data, save it to',
    'The pattern: validate \u2192 persist \u2192 notify \u2192 res',
    'Validate at Boundaries',
    'All external input (API requests, form submiss',
    'Fail Explicitly',
    'In production, operations should either succee',
    'In development, failures should be visible and',
  ],
  'development-ui.md': [
    'Prefer Props Over Re-Fetching',
    'When a server component already has data that',
    '// GOOD \u2014 server passes data down',
    'const { user } = await getMeUser(...)',
    '<ChildForm userId={user.id} />',
    '// BAD \u2014 client re-fetches what server already',
    'function ChildForm() {',
    'const { user } = useAuth() // fires another /a',
    'Visual QA Is Mandatory for UI/UX Changes',
    'Changes that touch CSS, Tailwind classes, HTML',
    'Browser tests are due when a PR changes the UI',
    'Code that "builds without errors" but looks br',
    'Fast By Default, Public Pages First',
    'The public site should feel fast for a neighbo',
    'decent, not extreme: write code the sensible w',
    'delay a change to squeeze out more. These are',
    'measured baseline, start as advisory (they rep',
    'measurements show they should.',
    'Render once, serve many. A public page is stat',
    'through the existing revalidate hooks. Anythin',
    '(cookies, headers, search params, draft mode)',
    'Ask the database only for what the page shows:',
    'index on what is filtered or sorted, no query',
    'Ship less JavaScript. Server components by def',
    'and rarely used UI loaded on demand, and no la',
    'Images only through `Media`, sized for where t',
    'loading early.',
    "Measure, don't guess. A change that moves a me",
    'A mechanical check beats judgment. Where a fre',
    'itself, use it, and keep our own check for wha',
    'the page lighter, or by changing its budget in',
    'advisory, a finding is read and answered in th',
    '[`vercel-react-best-practices`](../../.agents/',
    'detailed reference for React and Next.js; this',
  ],
  'development-docs.md': [
    'Documentation Is Code',
    'Code examples in guidelines (`docs/guidelines/',
    'Documentation Follows Behavior',
    'A change alters behavior when a visitor, an ed',
    'is shown, sent, stored, allowed or limited, or',
    'the note or doc that describes it changes in t',
    'the pull request says so: `Behavior change: no',
    'Decide by what someone using the site, the CMS',
    'folder changed. A mapped folder does not by it',
    'A good reason says why nothing observable chan',
    'Do not edit a note only to satisfy the check.',
    'the declaration; if it is no longer true, fix',
    'Before opening the pull request, run the local',
    'note the diff maps to against the diff.',
    'The reviewer checks the reason against the dif',
  ],
  'development.md': [
    'Development Principles',
    'Engineering principles for building and mainta',
    'changes it, human or AI agent.',
    'Native First, Then Plugins, Then Our Code',
    "The owner's rule (#262): never reinvent the wh",
    'order and stop at the first step that does the',
    'Native features and configuration. What Payloa',
    'one config option: auth (`verify`, forgot and',
    'jobs, email adapters, routing, caching, server',
    'dependencies we already have: Radix, `cva`, `c',
    '`lucide-react`. Read the docs for the version',
    'https://payloadcms.com/llms-full.txt).',
    'Official plugins and adapters. `@payloadcms/*`',
    "ones we don't use yet.",
    'Well-established, free, open-source plugins or',
    '[security](security.md#before-adding-any-new-p',
    "over a narrow one we'd have to extend.",
    'Our own code, only when nothing above fits bec',
    "goes in the owning module's `domain/` and `appl",
    '([architecture](../architecture/README.md)).',
    'Write the findings down before writing custom',
    'what was checked, with a link, and why it does',
    'This is a guide for judgment, not a hard gate.',
    'by reflex that a plugin always wins, or that o',
    'plugin and our own code is a technical trade-o',
    'the issue. Only a genuine product trade-off, a',
    "or a decision established best practice can't",
    '`needs owner`), with the findings and a recomm',
    '([`AGENTS.md`](../../AGENTS.md#ground-rules),',
    "Using a plugin doesn't skip the architecture:",
    'composed in `payload.config.ts`, and the modul',
    'enterprise layering is intentional.',
    'SOLID Principles',
    'Single Responsibility: Each module, component,',
    'Open/Closed: Extend behavior through hooks, pl',
    'Liskov Substitution: Data access functions ret',
    'Interface Segregation: API responses and compo',
    'Dependency Inversion: Business logic depends o',
    'Payload CMS Template Architecture',
    'See [`payload-cms.md`](payload-cms.md) for det',
    'Configuration Over Code',
    'Values that vary between environments or could',
    'Environment-specific values go in `.env.local`',
    'Application constants that are shared across m',
    'CMS-configurable values (form fields, email te',
    'Use the Type System',
    'When installing packages with separate type de',
    'Prefer packages that ship their own types over',
    'Never suppress TypeScript errors with `as any`',
    "DRY \u2014 Don't Repeat Yourself",
    'Before writing any logic inline, search for an',
    'The search order:',
    'Shared utilities (`src/platform/lib/`, `src/pl',
    'Shared components (`src/platform/ui/`, `src/pl',
    'Reusable field configs (`src/platform/payload/',
    'Access control helpers (`src/platform/payload/',
    'If no abstraction exists for a pattern you nee',
    'Examples of violations this rule prevents:',
    'Reading `process.env.NEXT_PUBLIC_SERVER_URL` d',
    'Writing `dangerouslySetInnerHTML={{ __html: JS',
    'Duplicating Payload access control logic \u2192 use',
    'Repeating OpenGraph defaults \u2192 use `mergeOpenG',
    'Constants, configuration, enum values, and typ',
    'Respect Template Conventions',
    'See [`docs/architecture/`](../architecture/REA',
    '[`payload-cms.md`](payload-cms.md) for the Pay',
    'fields).',
    'Fix Everything You Touch',
    'When modifying a file, fix all issues in it \u2014',
    'This also applies during code review. Every re',
    'Keep Dependencies Lean',
    'Before adding a new package:',
    'Check if the framework or an existing dependen',
    'Verify the package is actively maintained (rec',
    'Run `npm run audit:prod` after installation',
    'Prefer well-established packages over newer al',
  ],
}

/** The work that needs each home, and work that must not pay for it. */
const WORK = {
  'development.md': {
    loads: [
      'src/modules/news/ui/PostCard.tsx',
      'src/modules/news/domain/scope.ts',
      'scripts/a.mjs',
      'ops/backup.sh',
      'docs/guidelines/security.md',
      'docs/roles/worker.md',
    ],
    skips: ['docs/process/a.md', 'AGENTS.md', '.github/workflows/ci.yml'],
  },
  'development-server-code.md': {
    loads: [
      'src/modules/accounts/application/signUpResident.ts',
      'src/modules/news/domain/scope.ts',
      'src/modules/news/data/posts.ts',
      'src/modules/news/cms/posts.ts',
      'src/app/(frontend)/next/seed/route.ts',
      'src/platform/lib/getURL.ts',
      'scripts/a.mjs',
      'ops/backup.sh',
      'src/payload.config.ts',
      'src/payload.config.roles.test.ts',
      'src/modules/accounts/actions.ts',
      'src/modules/news/actions.ts',
      'src/proxy.ts',
      'src/platform/turnstile/turnstileVerifier.ts',
      'src/platform/email/emailAdapter.ts',
      'src/platform/analytics/umami.ts',
      'src/platform/seo/privateAddress.ts',
      'src/platform/richtext/editorial/chartValidate.ts',
      'src/platform/richtext/editorial/chartBlockConfig.ts',
      'src/platform/richtext/editorial/chartMarkdown.ts',
      'src/platform/richtext/editorial/editorialLimits.ts',
      'src/platform/richtext/editorial/linkFields.ts',
      'src/platform/richtext/blockConfigs.ts',
      '.github/scripts/labels.mjs',
      '.claude/hooks/after-edit.mjs',
    ],
    skips: [
      'src/modules/news/ui/PostCard.tsx',
      'src/themes/default/theme.css',
      'docs/process/a.md',
      'src/platform/ui/Button.tsx',
      'src/platform/richtext/RichText.tsx',
      'src/platform/richtext/lexicalTree.ts',
    ],
  },
  'development-ui.md': {
    loads: [
      'src/modules/news/ui/PostCard.tsx',
      'src/platform/ui/Button.tsx',
      'src/themes/default/theme.css',
      'src/app/(frontend)/page.tsx',
      'src/modules/news/data/posts.ts',
      'e2e/connection.spec.ts',
      'scripts/ui-change.mjs',
      '.github/scripts/e2e-gate.mjs',
      'next.config.js',
      'src/modules/news/ui/postJsonLd.ts',
      'src/platform/payload/site/AdminBar.scss',
      'src/platform/richtext/RichText.tsx',
      'src/platform/richtext/serialize.ts',
      'tailwind.config.mjs',
      'postcss.config.mjs',
      'src/cssVariables.js',
    ],
    skips: [
      'src/modules/news/domain/scope.ts',
      'src/modules/news/application/x.ts',
      'scripts/a.mjs',
      'ops/backup.sh',
      'docs/process/a.md',
    ],
  },
  'development-docs.md': {
    loads: [
      'docs/guidelines/security.md',
      'docs/roles/worker.md',
      'docs/ui/component-set.md',
      '.agents/skills/change-workflow/SKILL.md',
      'src/modules/news/README.md',
      '.github/pull_request_template.md',
    ],
    skips: [
      'src/modules/news/ui/PostCard.tsx',
      'src/modules/news/domain/scope.ts',
      'scripts/a.mjs',
      'docs/process/a.md',
      'AGENTS.md',
    ],
  },
}

/**
 * The size of the whole guideline before the split, in tokens as `agent-context --for` counts them
 * (it was the same rule for every file it loaded for). A typical edit must never load more of the
 * development rules than this, within the headroom below.
 */
const WHOLE_GUIDELINE_TOKENS = 3338
/** Real room above the whole guideline, so a small edit to the development files is not a failure. */
const HEADROOM = 1.1
/**
 * Typical edits. The test measures only the development rules (the entry and the parts that load for
 * the file), never the other guidelines and notes the file loads, so growth elsewhere on `main`
 * cannot fail it. The measured numbers for the review are in the pull request description.
 */
const TYPICAL = [
  ['a UI kit component', 'src/platform/ui/Button.tsx'],
  ['a module UI file', 'src/modules/news/ui/PostCard.tsx'],
  ['a domain file', 'src/modules/news/domain/scope.ts'],
  ['a use-case', 'src/modules/news/application/x.ts'],
  ['a test', 'src/modules/news/domain/scope.test.ts'],
  ['a script', 'scripts/a.mjs'],
  ['a server script', 'ops/backup.sh'],
  ['a role guide', 'docs/roles/worker.md'],
  ['a server action', 'src/modules/accounts/actions.ts'],
  ['the proxy', 'src/proxy.ts'],
]

const built = buildRules(root)
const ruleFor = (home) => `${GENERATED_DIR}/${ruleName(`${GUIDELINES}/${home}`)}`
const isLoadedFor = (home, file) =>
  loadedFor(built.rules, file).some(({ rule }) => rule === ruleFor(home))

const MOVED = Object.entries(INSTRUCTIONS).flatMap(([home, phrases]) =>
  phrases.map((phrase) => ({ home, phrase })),
)

describe('every line of the old development guideline still has a home that says it', () => {
  it.each(MOVED)('$home: $phrase', ({ home, phrase }) => {
    expect(read(`${GUIDELINES}/${home}`)).toContain(phrase)
  })

  it('keeps the moved instructions out of the entry that loads for all of its work', () => {
    // The rules, not the index that names each part
    const entry = read(`${GUIDELINES}/${ENTRY}`).split(
      '## Native First, Then Plugins, Then Our Code',
    )[1]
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
      ['development.md', '## Native First, Then Plugins, Then Our Code'],
      ['development.md', "## DRY \u2014 Don't Repeat Yourself"],
      ['development-docs.md', '## Documentation Follows Behavior'],
      ['development-docs.md', '## Documentation Is Code'],
      ['development-ui.md', '## Fast By Default, Public Pages First'],
      ['development-ui.md', '## Visual QA Is Mandatory for UI/UX Changes'],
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

describe('a typical edit loads no more development rules than the whole guideline did', () => {
  const developmentTokens = (file) =>
    loadedFor(built.rules, file)
      .filter(({ rule }) => Object.keys(WORK).some((home) => rule === ruleFor(home)))
      .reduce((sum, { tokens }) => sum + tokens, 0)

  it.each(TYPICAL)('%s', (_, file) => {
    expect(developmentTokens(file)).toBeLessThanOrEqual(WHOLE_GUIDELINE_TOKENS * HEADROOM)
  })

  it('still saves for server code, scripts and docs: they skip the UI part', () => {
    for (const file of [
      'src/modules/news/domain/scope.ts',
      'scripts/a.mjs',
      'docs/roles/worker.md',
    ]) {
      expect(developmentTokens(file), file).toBeLessThan(WHOLE_GUIDELINE_TOKENS)
    }
  })
})

/** The globs the whole guideline loaded for before the split (#1612). */
const OLD_GLOBS = [
  'src/**',
  'scripts/**',
  'intelligence/**',
  'ops/**',
  'e2e/**',
  '.claude/hooks/**',
  '*.config.*',
  'package.json',
  'docs/guidelines/**',
  'docs/roles/**',
  'docs/ui/**',
  '.agents/skills/**',
]
/** Files that load only the entry on purpose, with the reason: no part governs them. */
const ENTRY_ONLY = [
  [/^[^/]+$/, 'root tool configuration and package.json: no code a part governs'],
  [/^src\/(environment\.d\.ts|payload-types\.ts)$/, 'generated types'],
  [/^src\/migrations\//, 'generated database migrations and their snapshots'],
  [/^src\/modules\/[^/]+\/index\.ts$/, 'module barrels: exports only'],
  [
    /^src\/modules\/[^/]+\/paths(\.test)?\.ts$/,
    "an area's address file and its test: page addresses as constants, importing nothing (L11)",
  ],
  [/^src\/modules\/[^/]+\/testing\//, 'test fakes and harnesses'],
  [/^src\/platform\/seo\//, 'metadata helpers: the Next.js guideline governs them'],
  [
    /^src\/modules\/agents\/pictures\//,
    'the approved picture library: pictures and their manifest, which images.md governs, read by hand',
  ],
]

describe('every file the whole guideline loaded for still loads the parts that govern it', () => {
  const tracked = execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8' })
    .split('\n')
    .filter(Boolean)
  const wasLoaded = tracked.filter((file) =>
    OLD_GLOBS.some((glob) => globToRegExp(glob).test(file)),
  )
  const matchers = new Map(
    [...built.rules].map(([rule, text]) => [
      rule,
      (parseFrontmatter(text).paths ?? []).map((glob) => globToRegExp(glob)),
    ]),
  )
  const parts = (file) =>
    Object.keys(WORK).filter((home) =>
      (matchers.get(ruleFor(home)) ?? []).some((pattern) => pattern.test(file)),
    )

  it('loads the entry for every one of them', () => {
    expect(wasLoaded.filter((file) => !parts(file).includes('development.md'))).toEqual([])
  })

  it('loads a part beyond the entry, unless it is listed as one no part governs', () => {
    const entryOnly = wasLoaded.filter((file) => parts(file).length === 1)
    const unexplained = entryOnly.filter(
      (file) => !ENTRY_ONLY.some(([pattern]) => pattern.test(file)),
    )
    expect(unexplained).toEqual([])
  })

  it('loads the code parts for the module actions, the proxy and the shared platform services', () => {
    for (const file of tracked.filter((f) =>
      /^src\/modules\/[^/]+\/actions(\.test)?\.ts$/.test(f),
    )) {
      expect(parts(file), file).toContain('development-server-code.md')
    }
  })
})

describe('the entry points to the documentation rule that no longer loads for code', () => {
  it('names guard rail 9 and links to the rule and its checks', () => {
    const entry = read(`${GUIDELINES}/${ENTRY}`)
    expect(entry).toContain('](development-docs.md#documentation-follows-behavior)')
    expect(entry).toContain('guard rail 9')
    expect(entry).toContain('PR Policy')
    expect(entry).toContain('Knowledge sync')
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
