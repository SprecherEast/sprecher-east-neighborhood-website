/**
 * Proof that the repository describes how instructions load the way Claude Code and our generated
 * rules really do (#1628, part of #1590): no stale wording, and the one known gap (a path-scoped rule
 * does not load for work done only through `gh`, MCP tools or the browser) is stated where an agent
 * starts, with what to do about it.
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const flat = (file) => fs.readFileSync(path.join(root, file), 'utf8').replace(/\s+/g, ' ')

const THIS_FILE = 'scripts/agent-context.wording.test.mjs'

/** Every instruction a human or an agent reads: tracked docs, skills, adapters and the entry files. */
const instructionFiles = () =>
  execFileSync('git', ['ls-files', '*.md'], { cwd: root, encoding: 'utf8' })
    .split('\n')
    .filter(Boolean)
    .filter((file) => !file.startsWith('node_modules/') && !file.startsWith('docs/reference/'))
    .filter((file) => fs.existsSync(path.join(root, file)))

/** Wording that was true once or never was, with what is true instead. */
const STALE = [
  [
    /loaded by path/i,
    'role guides load by name through the brief; rules load when a matching file is touched',
  ],
  [
    /imported by `?CLAUDE\.md/i,
    'CLAUDE.md imports only AGENTS.md; the knowledge index is read on demand',
  ],
  [
    /imports it in `?CLAUDE\.md/i,
    'CLAUDE.md imports only AGENTS.md; the knowledge index is read on demand',
  ],
  [
    /only part loaded into every session/i,
    'only AGENTS.md and what it imports load into every session',
  ],
  [
    /kept small because it loads every session/i,
    'the knowledge index is read on demand, not loaded every session',
  ],
  [/\bload by path since\b/i, 'say when a rule loads: when a matching file is touched'],
  [
    /\bloads?\b[^.]{0,80}\bread(?:s)? or edit/i,
    'a rule loads when a matching file is read, written or edited: say all three',
  ],
]

describe('wording about how instructions load', () => {
  it.each(STALE)('no instruction says %s', (pattern, instead) => {
    const hits = instructionFiles()
      .filter((file) => file !== THIS_FILE)
      .filter((file) => pattern.test(flat(file)))
    expect(hits, `use instead: ${instead}`).toEqual([])
  })

  it('the setup note names every trigger the documentation names', () => {
    const text = flat('.claude/rules/claude-code-setup.md')
    expect(text).toMatch(/reads, writes or edits a matching file/)
    expect(text).toMatch(/single-file `cat` or `head`/)
  })
})

/** The loading gap has one home; everywhere else a reader starts, it is a command and a link. */
const GAP_HOME = 'docs/guidelines/writing-rules.md'
const GAP_LINK = /writing-rules\.md#loading-caveat/

describe('the loading gap is stated once, in its home', () => {
  it('says no path rule loads for gh, MCP or browser work, and what to run', () => {
    const text = flat(GAP_HOME)
    expect(text, 'gh').toMatch(/`gh`/)
    expect(text, 'MCP').toMatch(/MCP/)
    expect(text, 'browser').toMatch(/browser/)
    expect(text, 'remedy').toContain('npm run agent-context -- --for')
  })
})

describe('the other places where an agent starts give the command and link to the gap', () => {
  it.each([
    'AGENTS.md',
    'docs/guidelines/README.md',
    'docs/guidelines/development.md',
    '.claude/rules/claude-code-setup.md',
    'docs/knowledge/index.md',
  ])('%s has the remedy command and the link to the loading caveat', (file) => {
    const text = flat(file)
    expect(text, 'remedy').toContain('npm run agent-context -- --for')
    expect(text, 'link').toMatch(GAP_LINK)
  })
})
