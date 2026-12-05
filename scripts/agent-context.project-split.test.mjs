/**
 * Proof that splitting the project facts lost nothing and loads less (#1601, part of #1590 and
 * #1553): every line of the old `docs/project.md` is listed by a phrase with its new home, the rule
 * built for each home loads for the files its task touches and not for others, and a typical edit
 * now loads much less than it did. The baseline numbers were measured with
 * `npm run agent-context -- --for <file>` on the guidelines as they were when the split started
 * (the security guideline already split).
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { loadedFor } from './agent-context.mjs'
import { namedFiles, withinRuleLimit } from './agent-context.testkit.mjs'
import { GENERATED_DIR, buildRules, ruleName } from './agent-context-rules.mjs'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const DOCS = 'docs'
// Whitespace and bold markers collapsed, so a phrase matches across a line break
const read = (file) =>
  fs.readFileSync(path.join(root, file), 'utf8').replace(/\*\*/g, '').replace(/\s+/g, ' ')

/** Each line of the old `docs/project.md` by a phrase, under the file that holds it now. */
const INSTRUCTIONS = {
  'project/gotchas-dates.md': ['Timezone: Configured via `SITE_TIMEZONE`'],
  'project.md': [
    'Project facts',
    'What the Sprecher East website runs on and',
    'environment variables, and known gotchas.',
    'are in [`AGENTS.md`](../AGENTS.md), and',
    'Keep it current: a change that makes a line',
    'Project Overview',
    'Grassroots neighborhood website for',
    'It is an unofficial, AI-assisted initiative',
    'Repos:',
    'Website (this repo, PUBLIC):',
    'Strategy docs:',
  ],
  'project/stack.md': [
    'Framework: Next.js 16 (App Router,',
    'CSS: Tailwind CSS v4. Design tokens: the',
    'CMS: Payload CMS v3 Website Template at',
    'Auth: Payload native auth (Users collection',
    'Email: `@payloadcms/email-nodemailer` over',
    'Spam protection: Cloudflare Turnstile on',
    'Rich Text: Lexical editor with slash menu,',
    'Icons: Lucide React',
    'Payload docs for agents:',
    'Hosting: Hostinger VPS (Ubuntu 24.04, PM2 +',
    'Design Tokens',
    'Colors, radius and dark-mode values are',
    '`src/themes/default/theme.css`, and checked',
    '`src/platform/theme/themes.test.ts`',
    'light and dark values is in',
    'Payload CMS Plugins',
    'Plugin',
    'Form Builder',
    'Search',
    'Redirects',
    'Nested Docs',
    'Local Dev Setup',
    'npm install',
    'cp .env.local.example .env.local # fill in',
    'npm run dev # → http://localhost:3000',
    'Visit /admin for first-time Payload admin',
  ],
  'project/tooling.md': [
    'Tests: Vitest unit tests next to the code',
    'Unused code: knip (`npm run knip`, config',
    'Duplicate code: jscpd 4.3.0 (`npm run',
    'Knowledge note structure (#1460): `npm run',
    'System map data (#1462): `npm run',
    'Generated reference (#714): `npm run',
  ],
  'project/code-map.md': [
    'Architecture',
    'target structure (one module per business',
    '`src/platform/`, routes and composition',
    'of code goes, naming',
    'the [data',
    'Every business area has moved to that',
    'its rules (#137). The Payload website',
    'generated files) are listed in',
    'src/',
    'src/app/*.ts(x) Root route files: sitemap,',
    '(frontend)/ Public routes (home, posts,',
    '(payload)/ Payload admin and API routes',
    'modules/ One folder per business area',
    'accounts/ Who is signed in, sign-in and',
    'agents/ Agent access over MCP and the',
    'contact/ Form safeguards, the form block',
    'directory/ FAQ, local resources, team',
    'events/ Events and the upcoming rule',
    'news/ Posts, categories, search',
    'roadmap/ The public plan page, read from',
    'site/ CMS pages, page-builder blocks,',
    'verification/ Email confirmation by link,',
    'Shared kernel src/platform/lib/ Pure helpers:',
    'analytics/ The Umami visit counter and the',
    'email/ SMTP settings for password-reset and',
    'lib/ Pure helpers: paging, roles, dates and',
    'payload/ Role checks, access functions,',
    'richtext/ The `RichText` renderer, the',
    'seo/ Page metadata and Open Graph helpers',
    'service/ `runUseCase` and `runAction`, the',
    'theme/ The theme contract (`tokens.ts`),',
    'turnstile/ The robot check (Cloudflare',
    'ui/ The UI kit: `Button`, `Link`, `Media`,',
    'endpoints/seed/ Seed data and script',
    'migrations/ Database migrations (generated)',
    'payload.config.ts CMS composition:',
    'proxy.ts Next.js proxy (middleware)',
    'Key Files',
    'File',
    '`src/payload.config.ts`',
    '`src/app/(frontend)/globals.css`',
    '`src/themes/default/theme.css`',
    '`src/platform/theme/tokens.ts`',
    '`src/modules/site/cms/pages.ts`',
    '`src/modules/news/cms/posts.ts`',
    '`src/modules/events/cms/events.ts`',
    '`src/modules/accounts/cms/users.ts`',
    '`src/modules/verification/cms/`',
    '`src/platform/payload/media.ts`',
    '`src/modules/site/cms/`',
    '`src/modules/site/ui/`',
    '`src/app/icon.svg`, `favicon.ico`,',
    '`src/platform/payload/roles.ts`',
    '`src/platform/theme/`',
    '`ecosystem.config.cjs`',
    '`eslint.boundaries.config.mjs`',
    '`eslint.theme.config.mjs`',
    '`eslint.ui-kit.config.mjs`',
    '`intelligence/`',
    'before writing code. It has the',
  ],
  'project/environment.md': [
    'Env Vars (all secrets go in `.env.local`,',
    '`PAYLOAD_SECRET`',
    '`DATABASE_URI`',
    '`NEXT_PUBLIC_SERVER_URL`',
    '`PREVIEW_SECRET`',
    '`SITE_TIMEZONE`',
    '`NEXT_PUBLIC_TURNSTILE_SITE_KEY`,',
    '`NEXT_PUBLIC_UMAMI_WEBSITE_ID`',
    '`TURNSTILE_ALLOWED_HOSTNAMES`',
    '`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`,',
    '`CONTACT_NOTIFY_EMAIL`, `CONTACT_EMAIL_FROM`',
    '`GITHUB_READ_TOKEN`, `ROADMAP_GITHUB_REPO`',
    '`SEED_PASSWORD`',
    '`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`',
    '`PASSKEYS_ENABLED`',
    'System-level env vars (not in .env.local):',
    '`HOSTINGER_API_KEY`',
  ],
  'project/hosting.md': [
    'VPS / Hosting',
    'VM ID: 1371281',
    'Hostname: srv1371281.hstgr.cloud',
    'IP: 187.77.27.93',
    'Domain: sprechereast.com (live since',
    'OS: Ubuntu 24.04 with Docker',
    'Plan: KVM 1 (1 CPU, 4 GB RAM, 50 GB disk)',
    'Deploy path: /var/www/sprecher-east: the',
    'one folder per build in `releases/`, and',
    'Process manager: PM2 (process',
    'preview runs as `sprecher-east-pr-<number>`',
    'Next listens on `127.0.0.1:3000` only',
    'Web server: Caddy (HTTPS on 443 and HTTP on',
    'body limit on the form endpoints (#124)',
    'Analytics: Umami (self-hosted, Docker, in',
    'Postgres database not published), installed',
    '`UMAMI_ADMIN_PASSWORD` and the DNS record',
    'Caddy exposes it (`ops/install-umami.sh`,',
    'Backups: daily, weekly and pre-deploy',
    '`/var/backups/sprecher-east` (#148);',
    'Off-site backup: weekly, the newest daily',
    'Google Drive with rclone, once the public',
    'how it works, the signal, restore:',
    'Hostinger API: Use `$HOSTINGER_API_KEY` env',
    'API base: `https://developers.hostinger.com`',
    'Snapshot endpoint: `POST',
    'SSH: User `root`, port 22, key at',
    'CI/CD: every merge to `main` runs',
    'checks pass: GitHub Actions builds the',
    '`releases/<commit>`, and the VPS backs up,',
    "the site, switching back if it doesn't",
    'The server scripts are in',
    "Branches: GitHub deletes a pull request's",
    'setting "Automatically delete head',
    'to false in the repository settings',
    'Caddy config: `/etc/caddy/Caddyfile`. Rules',
    'validate) are in',
    'Developer site (#1459, #1530):',
    'site: the developer home page at `/`, the',
    'Storybook showcase at `/storybook/` (the',
    'project in `developer/` that exports plain',
    "theme; the site's own app holds no route",
    'the same Caddy through one block',
    'out of search engines; no app, database or',
    'release and publishes them after the',
    'that changes the Storybook showcase gets',
    'Live domains: `sprechereast.com` (HTTPS),',
    'domain sends HSTS (`max-age` in',
    '`includeSubDomains` or `preload`), and',
    '`https://sprechereast.com` with a 308',
    'Connected Tools',
    'Slack (MCP): sprechereast.slack.com,',
    'Analytics: Umami, self-hosted (see VPS /',
  ],
  'project/gotchas-cms.md': [
    'Row counts of lists in rich-text blocks',
    '`admin` key on nested lists: an array or',
    'npm installs: Always use',
    'Payload REST route: `REST_GET(config)` —',
    'Payload importMap: Auto-generated on dev',
    '`defaultSort`: Must be on collection root,',
    '`npx payload run` broken on Node v24: Use',
    '`graphql` package: Must install separately',
    '`overrideAccess`: Set it on every Local API',
    '`server-only`: Server code outside the CMS',
    'Cache tags: Expire them with',
    'Agents and MCP (#336): agents use',
    'Live Preview: posts and events (#363) open',
    'Draft Preview: Requires `PREVIEW_SECRET`',
  ],
  'project/gotchas-site.md': [
    '`next build` skips the type check:',
    '`Critical-CH` is sent to the admin only:',
    'The release is built without content: the',
    'Dependency audit exceptions (#1285): the',
    "Proxy: `src/proxy.ts` (Next 16's name for",
    'Upload URLs stay relative: `getMediaUrl()`',
    'Sign-in cookie is Secure in production: the',
    '"Keep me signed in" is our code, not a',
    'Open the site at exactly',
  ],
}

/** The work that needs each home, and work that must not pay for it. */
const UI = 'src/modules/news/ui/PostCard.tsx'
const DOMAIN = 'src/modules/news/domain/scope.ts'
const WORK = {
  'project.md': {
    loads: [
      UI,
      DOMAIN,
      'scripts/a.mjs',
      'ops/backup.sh',
      '.github/workflows/ci.yml',
      'package.json',
    ],
    skips: [],
  },
  'project/stack.md': {
    loads: [UI, DOMAIN, 'package.json', 'next.config.js'],
    skips: ['scripts/a.mjs', 'ops/backup.sh', '.github/workflows/ci.yml'],
  },
  'project/tooling.md': {
    loads: [
      'scripts/a.mjs',
      'e2e/a.spec.ts',
      '.github/workflows/ci.yml',
      'knip.jsonc',
      '.jscpd.json',
      'vitest.config.ts',
      'src/modules/news/domain/scope.test.ts',
      'docs/knowledge/note-schema.json',
    ],
    skips: [UI, DOMAIN],
  },
  'project/code-map.md': {
    loads: [
      'src/app/(frontend)/page.tsx',
      'src/platform/ui/Button.tsx',
      'src/payload.config.ts',
      'eslint.boundaries.config.mjs',
      'docs/architecture/README.md',
    ],
    skips: [UI, DOMAIN, 'scripts/a.mjs', '.github/workflows/ci.yml'],
  },
  'project/environment.md': {
    loads: [
      '.env.local',
      'src/environment.d.ts',
      'src/platform/payload/generatePreviewPath.ts',
      'src/app/(frontend)/next/preview/route.ts',
      'ops/environment.sh',
      'src/platform/email/emailAdapter.ts',
      '.github/workflows/deploy.yml',
    ],
    skips: [UI, DOMAIN, 'scripts/a.mjs', '.github/workflows/ci.yml'],
  },
  'project/hosting.md': {
    loads: [
      'ops/backup.sh',
      'ecosystem.config.cjs',
      '.github/workflows/deploy.yml',
      '.github/scripts/deploy-paths.sh',
    ],
    skips: [UI, DOMAIN, 'scripts/a.mjs', '.github/workflows/ci.yml'],
  },
  'project/gotchas-cms.md': {
    loads: [
      'src/modules/news/cms/posts.ts',
      'src/modules/news/data/posts.ts',
      'src/modules/accounts/use-cases/signUpResident.ts',
      'src/payload.config.ts',
      'src/platform/payload/roles.ts',
      'src/modules/events/server.ts',
    ],
    skips: [UI, DOMAIN, 'scripts/a.mjs', 'ops/backup.sh', '.github/workflows/ci.yml'],
  },
  'project/gotchas-dates.md': {
    loads: [
      'src/modules/events/domain/thisWeek.ts',
      'src/modules/events/use-cases/findEventsThisWeek.ts',
      'src/modules/events/data/queries.ts',
      'src/modules/accounts/domain/emailWhen.ts',
      'src/modules/roadmap/domain/stats.ts',
      'src/platform/lib/timezone.ts',
      'src/app/(frontend)/events/page.tsx',
    ],
    skips: ['scripts/a.mjs', 'ops/backup.sh', '.github/workflows/ci.yml'],
  },
  'project/gotchas-site.md': {
    loads: [
      'next.config.js',
      'src/proxy.ts',
      'src/platform/ui/Button.tsx',
      'src/modules/accounts/ui/SignInForm.client.tsx',
      'ops/backup.sh',
    ],
    skips: [UI, DOMAIN, 'scripts/a.mjs', '.github/workflows/ci.yml'],
  },
}

/**
 * The size of the whole project facts before the split, in tokens as `agent-context --for`
 * counts it (one rule that loaded for every file it matched). A typical edit must never load more of
 * its rules than this, within the headroom below.
 */
const WHOLE_TOKENS = 8368
/** Real room above the whole project facts, so a small edit to its files is not a failure. */
const HEADROOM = 1.1
/**
 * Typical edits. The test measures only the split's own rules loaded for the file (the entry and the
 * parts that match it), never the other guidelines and notes the file loads, so growth elsewhere on
 * `main` cannot fail it. The measured numbers for the review are in the pull request description.
 */
const TYPICAL = [
  ['a UI file', UI],
  ['a domain file', DOMAIN],
  ['a script', 'scripts/a.mjs'],
  ['a workflow', '.github/workflows/ci.yml'],
  ['a server script', 'ops/backup.sh'],
]

const built = buildRules(root)
const ruleFor = (home) => `${GENERATED_DIR}/${ruleName(`${DOCS}/${home}`)}`
const isLoadedFor = (home, file) =>
  loadedFor(built.rules, file).some(({ rule }) => rule === ruleFor(home))

const MOVED = Object.entries(INSTRUCTIONS).flatMap(([home, phrases]) =>
  phrases.map((phrase) => ({ home, phrase })),
)

describe('every line of the old project facts still has a home that says it', () => {
  it.each(MOVED)('$home: $phrase', ({ home, phrase }) => {
    expect(read(`${DOCS}/${home}`)).toContain(phrase)
  })

  it('holds each part within the size a rule that loads on demand may have', () => {
    for (const home of Object.keys(INSTRUCTIONS)) {
      const text = fs.readFileSync(path.join(root, DOCS, home), 'utf8')
      expect(withinRuleLimit(text), home).toBe(true)
    }
  })

  it('has an entry that says what each part holds and links to it', () => {
    const entry = read(`${DOCS}/project.md`)
    for (const home of Object.keys(INSTRUCTIONS).filter((h) => h !== 'project.md')) {
      expect(entry, home).toContain(`](${home})`)
    }
  })

  it('keeps every relative link in the parts pointing at a file that exists', () => {
    const broken = []
    for (const home of Object.keys(INSTRUCTIONS)) {
      const text = fs.readFileSync(path.join(root, DOCS, home), 'utf8')
      for (const [, target] of text.matchAll(/\]\((?!https?:|mailto:|#|\/)([^)\s#]+)/g)) {
        const resolved = path.join(root, DOCS, path.dirname(home), target)
        if (!fs.existsSync(resolved)) broken.push(`${home}: ${target}`)
      }
    }
    expect(broken).toEqual([])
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
  const ownTokens = (file) =>
    loadedFor(built.rules, file)
      .filter(({ rule }) => Object.keys(WORK).some((home) => rule === ruleFor(home)))
      .reduce((sum, { tokens }) => sum + tokens, 0)

  it.each(TYPICAL)('%s loads no more than the whole project facts did', (_, file) => {
    expect(ownTokens(file)).toBeLessThanOrEqual(WHOLE_TOKENS * HEADROOM)
  })

  it('loads only the entry of the project facts for a script edit, besides the tooling part', () => {
    const facts = loadedFor(built.rules, 'scripts/a.mjs').filter(({ rule }) =>
      rule.includes('--project'),
    )
    expect(facts.map(({ rule }) => rule).sort()).toEqual(
      [ruleFor('project.md'), ruleFor('project/tooling.md')].sort(),
    )
  })
})

describe('every file a part names loads that part', () => {
  const tracked = execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8' })
    .split('\n')
    .filter(Boolean)
  it.each(Object.keys(WORK))('%s', (home) => {
    const text = fs.readFileSync(path.join(root, DOCS, home), 'utf8')
    const missed = namedFiles(text, tracked).filter((file) => !isLoadedFor(home, file))
    expect(missed).toEqual([])
  })
})
