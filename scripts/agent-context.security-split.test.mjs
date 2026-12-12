/**
 * Proof that splitting the security guideline lost nothing and loads less (#1564, part of #1590 and
 * #1553): every instruction in the old `security.md` is listed by a phrase with its new home, the
 * rule built for each home loads for the files its task touches and not for others, and a typical
 * edit now loads much less than it did. The baseline numbers were measured on `main` before the
 * split with `npm run agent-context -- --for <file>`.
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
const GUIDELINES = 'docs/guidelines'
// Whitespace and bold markers collapsed, so a phrase matches across a line break
const read = (file) =>
  fs.readFileSync(path.join(root, file), 'utf8').replace(/\*\*/g, '').replace(/\s+/g, ' ')

/** Each instruction of the old `security.md` by a phrase, under the file that holds it now. */
const INSTRUCTIONS = {
  'security.md': [
    'Before adding any new package',
    'Check the package on npm — look at weekly',
    'Prefer packages that are widely used (>1M',
    'Run `npm run audit:prod` after every `npm in',
    'Avoid packages with known CVEs. If a CVE',
    'Prefer built-in Node.js/Next.js features',
    'When writing code',
    'Never use `eval()`, `Function()` constructor',
    'Never interpolate user input into SQL,',
    'Validate and sanitize all user input at',
    'Use `encodeURIComponent()` when building URL',
    'Never log sensitive data (passwords,',
    'Use `overrideAccess: true` only in server-si',
    'Set appropriate CORS headers on API routes',
    'Never disable TypeScript strict checks or',
    'No PII in source code',
    'Never hardcode real email addresses, phone',
    'Use environment variables for all email',
    '`.env.local.example` must use placeholder va',
    'Console logs must never include',
    'Sanitize user input before placing it in',
    'When validating select/dropdown values',
    'Seed data passwords must use',
    'All seed email addresses must use',
    'Secrets management',
    'All secrets go in',
    'System-level env vars (like',
    'Never hardcode API keys, passwords, or',
    'Use `process.env.VAR_NAME` to access secrets',
    'Before every commit, check staged files for',
    'Never commit',
  ],
  'security-access.md': [
    'When handling auth and sessions',
    '`PAYLOAD_SECRET` must be a strong random str',
    'Payload handles session cookies natively',
    'Sign-in length (#587): a sign-in lasts',
    "Payload's built-in access control protects",
    'Never store tokens or secrets in',
    'Never expose user roles or permissions in',
    'Never surface raw backend errors on auth',
    'RBAC is enforced via',
    'Five roles (#520):',
    'Users collection access:',
    'Agent access over MCP (#336): agents',
    'OAuth sign-in for MCP clients (#1501,',
    'Sign-up (#187):',
    "Forgot password (#282): only the site's",
    'Scopes for each connected AI tool (#1499,',
    'Sign in with Google (#188,',
    'Connect Google to an account with a',
    'Sign in with a passkey (#1315,',
    'Robot check keys in production (#869):',
    'Site-wide limits on public account forms',
    'Content collections (Pages, Posts,',
    'Utility collections (Categories, Media,',
    'Plugin collections: Search →',
    'Audit access control when adding new',
    "Set every operation explicitly: Payload's",
    'A field only the server sets refuses writes',
    'Custom routes check the role, not just',
    'When changing roles or adding new roles:',
  ],
  'security-dependencies.md': [
    'Dependency Security Guardrails',
    'Agent rules (during development): Check',
    'Pre-commit hook (local):',
    'CI pipeline (PR gate):',
    'Dependabot (ongoing): Weekly scans with',
    'Use `overrides` in package.json scoped to th',
    'Dismiss unfixable alerts with a clear',
    'Document any overrides in PR description so',
    'When no fixed release exists and no',
    'GitHub Security Features (Active)',
    'Secret scanning: detects leaked credentials',
    'Push protection: blocks pushes containing',
    'Dependabot alerts: flags vulnerable',
    'Dependabot security updates: auto-PRs for',
    'Dependabot grouping: patches and minors',
    'CodeQL: semantic code analysis on every PR',
    'Dependency audit: CI blocks PRs with',
  ],
  'security-server.md': [
    'Infrastructure Security',
    'SSH key-based auth only on VPS (no password',
    'Caddy handles SSL/TLS automatically when',
    'PM2 runs the app as a managed process',
    'The VPS credentials are secrets of the',
    'NEVER overwrite',
    'Always back up before editing:',
    'Always validate before reloading:',
    'Live domains (',
    '`ops/preview-caddy.sh` writes only files in ',
    '`ops/developer-site.sh` (#1459, #1530) write',
  ],
  'security-previews.md': [
    'Pull request previews',
    'Its own secrets, no real keys (#1344):',
    'Never printed: the deploy log is public,',
    'No basic auth on previews: they hold only',
    'One restricted account (#1345): the',
    'Caddy is changed only by a root script the',
    'The installer changes nothing on doubt',
    "A preview can't read production (#1346):",
    "A preview can't reach Caddy's admin",
    "A preview can't schedule jobs that outlive",
    'The isolation check',
    "Production's published content reaches a",
    'An upload is limited by what it unpacks',
    'A production sign-in cookie signs no one in',
    'The workflow keeps the key away from',
    'A preview has a throwaway test account per',
    "A preview's sign-in is handed out sealed,",
    "Previews have no basic auth (the owner's",
  ],
  'security-agents.md': [
    'Agents and the rules that bind them',
    'Agents never change their own guardrails.',
    'Code-owner review is not required yet',
    'An agent that coordinates other agents (the',
  ],
}

/** The work that needs each home, and work that must not pay for it. */
const WORK = {
  'security.md': {
    loads: [
      'src/modules/news/ui/PostCard.tsx',
      'scripts/a.mjs',
      'ops/deploy.sh',
      '.github/workflows/ci.yml',
      'package.json',
      '.env.local',
    ],
    skips: [],
  },
  'security-access.md': {
    loads: [
      'src/modules/accounts/application/signUpResident.ts',
      'src/modules/agents/cms/mcp.ts',
      'src/platform/payload/roles.ts',
      'src/platform/lib/roles.ts',
      'src/modules/news/cms/posts.ts',
      'src/payload.config.ts',
      'src/app/(frontend)/sign-up/page.tsx',
      'src/app/(frontend)/next/seed/route.ts',
      '.github/scripts/robot-check-gate.sh',
      'src/app/(frontend)/account/page.tsx',
      'src/app/(frontend)/oauth/token/route.ts',
      'src/platform/lib/fetchMetadata.ts',
      'src/platform/lib/humanCheck.ts',
      'src/platform/lib/clientIp.ts',
      'src/platform/lib/slidingWindow.ts',
      'src/platform/lib/readLimitedBody.ts',
      'src/payload.config.protectedFields.test.ts',
      'next.config.js',
      '.env.local.example',
      'ops/caddy-limits.sh',
    ],
    skips: ['src/modules/news/ui/PostCard.tsx', 'scripts/a.mjs', 'ops/deploy.sh'],
  },
  'security-dependencies.md': {
    loads: [
      'package.json',
      'package-lock.json',
      '.nsprc',
      '.github/dependabot.yml',
      'scripts/audit-prod.mjs',
    ],
    skips: [
      'src/modules/news/ui/PostCard.tsx',
      'src/modules/news/domain/scope.ts',
      'scripts/a.mjs',
    ],
  },
  'security-server.md': {
    loads: ['ops/deploy-release.sh', 'ecosystem.config.cjs', '.github/workflows/deploy.yml'],
    skips: ['src/modules/news/ui/PostCard.tsx', 'scripts/a.mjs', '.github/workflows/ci.yml'],
  },
  'security-previews.md': {
    loads: [
      'ops/preview-copy.sh',
      'ops/install-preview-access.sh',
      '.github/workflows/preview.yml',
      '.github/actions/preview-ssh/action.yml',
      '.github/scripts/preview-deploy.sh',
      'e2e/previewSeed.ts',
      'ops/backup-db.mjs',
    ],
    skips: ['src/modules/news/ui/PostCard.tsx', 'ops/backup.sh', '.github/workflows/ci.yml'],
  },
  'security-agents.md': {
    loads: [
      'AGENTS.md',
      'CLAUDE.md',
      '.agents/skills/change-workflow/SKILL.md',
      '.claude/settings.json',
      '.github/CODEOWNERS',
      'docs/guidelines/security.md',
      'docs/roles/worker.md',
      'docs/process/project-management.md',
    ],
    skips: ['src/modules/news/ui/PostCard.tsx', 'scripts/a.mjs', 'ops/deploy.sh'],
  },
}

/**
 * The size of the whole security guideline before the split, in tokens as `agent-context --for`
 * counts it (one rule that loaded for every file it matched). A typical edit must never load more of
 * its rules than this, within the headroom below.
 */
const WHOLE_TOKENS = 11564
/** Real room above the whole security guideline, so a small edit to its files is not a failure. */
const HEADROOM = 1.1
/**
 * Typical edits. The test measures only the split's own rules loaded for the file (the entry and the
 * parts that match it), never the other guidelines and notes the file loads, so growth elsewhere on
 * `main` cannot fail it. The measured numbers for the review are in the pull request description.
 */
const TYPICAL = [
  ['a UI file', 'src/modules/news/ui/PostCard.tsx'],
  ['a domain file', 'src/modules/news/domain/scope.ts'],
  ['a script', 'scripts/a.mjs'],
  ['a workflow', '.github/workflows/ci.yml'],
  ['a server script', 'ops/backup.sh'],
]

const built = buildRules(root)
const ruleFor = (home) => `${GENERATED_DIR}/${ruleName(`${GUIDELINES}/${home}`)}`
const isLoadedFor = (home, file) =>
  loadedFor(built.rules, file).some(({ rule }) => rule === ruleFor(home))

const MOVED = Object.entries(INSTRUCTIONS).flatMap(([home, phrases]) =>
  phrases.map((phrase) => ({ home, phrase })),
)

describe('every instruction of the old security guideline still has a home that says it', () => {
  it.each(MOVED)('$home: $phrase', ({ home, phrase }) => {
    expect(read(`${GUIDELINES}/${home}`)).toContain(phrase)
  })

  it('keeps the moved instructions out of the entry that loads for all code', () => {
    // The rules, not the index above them that names each part
    const entry = read(`${GUIDELINES}/security.md`).split('## Agent Security Rules')[1]
    for (const { home, phrase } of MOVED.filter(({ home: h }) => h !== 'security.md')) {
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
    const entry = read(`${GUIDELINES}/security.md`)
    for (const home of Object.keys(INSTRUCTIONS).filter((h) => h !== 'security.md')) {
      expect(entry, home).toContain(`](${home})`)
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
  const ownTokens = (file) =>
    loadedFor(built.rules, file)
      .filter(({ rule }) => Object.keys(WORK).some((home) => rule === ruleFor(home)))
      .reduce((sum, { tokens }) => sum + tokens, 0)

  it.each(TYPICAL)('%s loads no more than the whole security guideline did', (_, file) => {
    expect(ownTokens(file)).toBeLessThanOrEqual(WHOLE_TOKENS * HEADROOM)
  })

  it('loads only the entry of the security guideline for a UI edit', () => {
    const security = loadedFor(built.rules, 'src/modules/news/ui/PostCard.tsx').filter(({ rule }) =>
      rule.includes('--security'),
    )
    expect(security.map(({ rule }) => rule)).toEqual([ruleFor('security.md')])
    expect(security[0].tokens).toBeLessThan(1500)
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
