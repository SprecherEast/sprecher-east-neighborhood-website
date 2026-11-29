import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

const ROOT = path.resolve(import.meta.dirname, '..')
const read = (file) => readFileSync(path.join(ROOT, file), 'utf8')

const DEV_DOCS = 'docs/guidelines/development-docs.md'
const COMPONENT_SET = 'docs/ui/component-set.md'
const DEV_DOCS_LINK = 'development-docs.md#documentation-follows-behavior'
const COMPONENT_LINK = 'component-set.md#rules-every-component-follows'

/** Every markdown file that instructs a worker, a reviewer or an agent about notes. */
function markdownIn(dir) {
  return readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((item) => {
    const file = `${dir}/${item.name}`
    if (item.isDirectory()) return markdownIn(file)
    return item.name.endsWith('.md') ? [file] : []
  })
}
const instructions = [
  ...['.agents/skills', 'docs/guidelines', 'docs/ui', 'docs/roles', 'docs/process'].flatMap(
    markdownIn,
  ),
  ...markdownIn('docs/architecture/decisions'),
  'docs/knowledge/note-template.md',
  '.github/pull_request_template.md',
  'AGENTS.md',
  'CLAUDE.md',
]
const flat = (text) => text.replace(/\s+/g, ' ')

const NOTE = '(?:\\w+ ){0,2}notes?'
/**
 * An exemption from the note rule, by meaning: a sentence about a note that says one is not needed,
 * not required, can be skipped or is excused, however it is worded. Three shapes cover the ways a
 * sentence can say that: a negated need, an absence presented as the excuse, an explicit pass.
 */
const EXEMPTION = [
  // a negated need: "does not need a note", "no note is needed", "a note isn't required", "needs none"
  new RegExp(
    `\\b(?:no|not|n't|never|without)\\b[^.;]{0,25}\\b(?:need|needs|needed|require|requires|required|necessary)\\b[^.;]{0,30}\\b${NOTE}`,
    'i',
  ),
  new RegExp(
    `\\b${NOTE}\\b[^.;]{0,30}\\b(?:isn't|aren't|(?:is|are|be) (?:not|no longer)) (?:needed|required|necessary)\\b`,
    'i',
  ),
  new RegExp(`\\b${NOTE}\\b[^.;]{0,50}\\bneeds? none\\b`, 'i'),
  new RegExp(`\\bno ${NOTE}\\b[^.;]{0,30}\\b(?:needed|required|necessary)\\b`, 'i'),
  // an absence offered as the excuse: "no note yet: say so", "except where there is no note"
  new RegExp(
    `\\b(?:except|unless|unless there is|when there is|where there is)\\b[^.;]{0,40}\\bno ${NOTE}\\b`,
    'i',
  ),
  new RegExp(`\\bno ${NOTE} yet\\b`, 'i'),
  // an explicit pass: a missing note that is "no Blocker", "fine", "skipped" or "exempt"
  new RegExp(
    `\\b${NOTE}\\b[^.;]{0,60}\\b(?:no blocker|is fine|may be skipped|can be skipped|exempt)\\b`,
    'i',
  ),
]
// A sentence that denies the exemption is the rule itself, not a breach of it.
const DENIES = /\b(?:never|not) (?:a|an) (?:reason|excuse|exemption)\b|\bnever an exemption\b/i
const sentences = (text) =>
  flat(text)
    .split(/(?<=[.!?:;])\s+/)
    .map((sentence) => sentence.trim())
const exemptions = (text) =>
  sentences(text).filter(
    (sentence) => EXEMPTION.some((pattern) => pattern.test(sentence)) && !DENIES.test(sentence),
  )

describe('the note and component-note process', () => {
  it('never excuses a module, component or change from the note rule, however it is worded', () => {
    const offenders = instructions.flatMap((file) =>
      exemptions(read(file)).map((sentence) => `${file}: ${sentence}`),
    )
    expect(offenders).toEqual([])
  })

  it('recognises an exemption by meaning, including the wording the review skill once had', () => {
    for (const sentence of [
      'A module with no note yet needs none.',
      'A change with no matching sentence is a Blocker, except in a module with no note yet: say so, no Blocker.',
      'A service does not need a note.',
      'No note is needed for a new helper.',
      'No note needed here.',
      "A note isn't required for a small component.",
      'The note is not required.',
      'Skip it when there is no note.',
    ]) {
      expect(exemptions(sentence), sentence).not.toEqual([])
    }
    for (const sentence of [
      'Having no note is never a reason to skip this.',
      'A shared component always has its own or its group note.',
      'Do not edit a note only to satisfy the check.',
    ]) {
      expect(exemptions(sentence), sentence).toEqual([])
    }
  })

  it('keeps the rule for a change with no mapped note in one home', () => {
    expect(flat(read(DEV_DOCS))).toMatch(/no mapped note/i)
    for (const file of [
      '.agents/skills/write-code/SKILL.md',
      '.agents/skills/self-review/SKILL.md',
    ]) {
      expect(read(file), file).toContain(DEV_DOCS_LINK)
    }
  })

  it('keeps the rule for a shared component note in one home, named with its check', () => {
    const home = flat(read(COMPONENT_SET))
    expect(home).toContain('Its own note, or its group')
    expect(home).toContain('scripts/knowledge-structure/ui-notes.test.mjs')
    for (const file of [
      'docs/guidelines/guard-rails.md',
      'docs/guidelines/components-and-content.md',
      '.agents/skills/write-code/SKILL.md',
      '.agents/skills/self-review/SKILL.md',
    ]) {
      expect(read(file), file).toContain(COMPONENT_LINK)
    }
  })

  it('does not restate the component note rule where it only links', () => {
    expect(flat(read('docs/guidelines/guard-rails.md'))).not.toMatch(/a `feature` note in a folder/)
  })
})
