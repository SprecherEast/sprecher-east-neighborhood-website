/**
 * Proof that the role guides, the skills (and their reference files), the Claude Code subagent
 * registrations and the adapter notes name only files that exist (#1629, part of #1590): a worker
 * who follows a moved path loses time or invents a location. Every Markdown link target and every
 * backticked repo path they name must resolve; a link anchor must match a heading in its target.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

const walk = (dir) =>
  fs.existsSync(path.join(root, dir))
    ? fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((entry) => {
        const rel = `${dir}/${entry.name}`
        return entry.isDirectory() ? walk(rel) : [rel]
      })
    : []

export const guideFiles = () =>
  [
    ...walk('docs/roles'),
    ...walk('.agents/skills'),
    ...walk('.claude/agents'),
    '.claude/rules/claude-code-setup.md',
  ].filter((file) => file.endsWith('.md') && fs.existsSync(path.join(root, file)))

/** Folders the guides name that are built, not tracked: absent in a fresh clone. */
const GENERATED = [
  '.claude/worktrees', // made by each session
  '.claude/rules/generated', // built at session start by `npm run agent-context -- --write`
  'docs/reference', // built by the reference generators
]
const TOP = ['docs', 'src', 'scripts', '.agents', '.claude', '.github', 'intelligence', 'tests']
const slug = (heading) =>
  heading
    .toLowerCase()
    .replace(/[`*_]/g, '')
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .trim()
    .replace(/\s/g, '-')

const anchorsOf = (file) =>
  new Set(
    [...fs.readFileSync(path.join(root, file), 'utf8').matchAll(/^#{1,6}\s+(.+?)\s*$/gm)].map(
      ([, heading]) => slug(heading),
    ),
  )

/** The paths a guide names, as { target, anchor, how } with target relative to the repo root. */
export function namedPaths(file, text) {
  const out = []
  const stripped = text.replace(/```[\s\S]*?```/g, '')
  for (const [, href] of stripped.matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^(https?:|mailto:)/.test(href)) continue
    const [target, anchor] = href.split('#')
    const resolved = !target
      ? file
      : target.startsWith('/')
        ? target.slice(1)
        : path.posix.join(path.posix.dirname(file), target)
    out.push({ target: resolved, anchor, how: `link ${href}` })
  }
  for (const [, token] of stripped.matchAll(/`([^`\s]+)`/g)) {
    const clean = token.replace(/[,.:;]+$/, '').replace(/^\.\//, '')
    const [target, anchor] = clean.split('#')
    if (!TOP.some((top) => target.startsWith(`${top}/`))) continue
    if (GENERATED.some((prefix) => target.startsWith(prefix))) continue
    if (/[*<>{}$=|]|\.\.\./.test(target) || /\/(NNN|N)\b/.test(target)) continue
    out.push({ target: target.replace(/\/$/, ''), anchor, how: `path ${token}` })
  }
  return out
}

describe('paths named by role guides, skills, subagents and adapter notes', () => {
  const files = guideFiles()

  it('covers the guides it should', () => {
    expect(files).toContain('docs/roles/worker.md')
    expect(files).toContain('.agents/skills/write-code/SKILL.md')
    expect(files).toContain('.claude/agents/worker.md')
  })

  it.each(files)('%s names only files that exist', (file) => {
    const text = fs.readFileSync(path.join(root, file), 'utf8')
    const broken = namedPaths(file, text)
      .filter(({ target }) => !fs.existsSync(path.join(root, target)))
      .map(({ how }) => how)
    expect(broken).toEqual([])
  })

  it.each(files)('%s links only to headings that exist', (file) => {
    const text = fs.readFileSync(path.join(root, file), 'utf8')
    const broken = namedPaths(file, text)
      .filter(({ target, anchor }) => {
        if (!anchor || !target.endsWith('.md') || !fs.existsSync(path.join(root, target)))
          return false
        return !anchorsOf(target).has(anchor)
      })
      .map(({ how }) => how)
    expect(broken).toEqual([])
  })
})

describe('the Showcase example format comment', () => {
  it('points to the file that holds the section', () => {
    const source = fs.readFileSync(path.join(root, 'src/platform/ui/example.ts'), 'utf8')
    const header = source.slice(0, source.indexOf('\n */'))
    expect(header).toContain('docs/ui/showcase-examples.md')
    expect(header).not.toContain('docs/ui/component-set.md')
  })
})

describe('folders that are built, not tracked', () => {
  it('are not required to exist in a fresh clone', () => {
    const named = namedPaths(
      'docs/roles/x.md',
      'See `.claude/rules/generated/` and `docs/roles/worker.md`.',
    )
    expect(named.map(({ target }) => target)).toEqual(['docs/roles/worker.md'])
  })
})
