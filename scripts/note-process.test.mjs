import { existsSync, readdirSync, readFileSync } from 'node:fs'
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
  ...markdownIn('docs/product'),
  ...(existsSync(path.join(ROOT, '.claude/agents')) ? markdownIn('.claude/agents') : []),
  '.claude/rules/claude-code-setup.md',
  'docs/project.md',
  'docs/knowledge/index.md',
  'docs/knowledge/note-template.md',
  '.github/pull_request_template.md',
  'AGENTS.md',
  'CLAUDE.md',
]
const flat = (text) => text.replace(/\s+/g, ' ')

/**
 * A pattern guard for the meaning of an exemption, not a judgment of it: a sentence about a note
 * is flagged when, with contractions written out ("doesn't" becomes "does not"), it carries one of
 * three ideas: an obligation negated, an excuse, or an absence offered as the excuse. The ideas are
 * word groups, so a new wording of the same idea is caught; a sentence that denies the exemption is
 * the rule itself and passes, and so does a "note update" or "note type" that is about the change, not the rule.
 */
const NOTE = '(?:\\w+ ){0,2}notes?\\b(?! (?:updates?|types?|schema))'
const NEGATION = '(?:no|not|never|without|nothing|none)'
// "mandatory" and a predicate "expected" ("is not expected") carry the same duty as "required".
const OBLIGATION =
  '(?:need|needs|needed|require|required|requires|necessary|mandatory|(?<=\\b(?:is|are|be|not|never) )expected|have to|has to|must)'
// Leaving a note out, in any wording: skipping, omitting, not bothering, going without, leaving out.
const EXCUSE =
  '(?:unnecessary|optional|skip|skipped|skippable|omit|omitted|omits|bother|exempt|exempted|excused|fine|ok|okay|no blocker|nothing to (?:update|do|write)|leave (?:it |them )?out|left out|go(?:es)? without|do(?:es)? without)'
// What follows a duty to carve something out of it: "required, but not for scripts", "except ...".
const CARVE_OUT = '(?:,? (?:but|except|other than|apart from)\\b|, (?:not|never) (?:for|in|on)\\b)'
// What a sentence about a missing note says to do instead of excusing it.
const DUTY = '(?:change|update|write|add|declare|fix|record|create|edit)'
const EXEMPTION = [
  // a negated obligation, either order: "does not need a note", "a note is not required"
  new RegExp(`\\b${NEGATION}\\b[^.;]{0,25}\\b${OBLIGATION}\\b[^.;]{0,30}\\b${NOTE}`, 'i'),
  new RegExp(`\\b${NOTE}[^.;]{0,40}\\b${NEGATION}\\b[^.;]{0,15}\\b${OBLIGATION}\\b`, 'i'),
  new RegExp(`\\b${NOTE}[^.;]{0,50}\\bneeds? none\\b`, 'i'),
  new RegExp(`\\bno ${NOTE}[^.;]{0,30}\\b${OBLIGATION}\\b`, 'i'),
  // the duty first, the carve-out after: "a note is required, but not for scripts", "must have a note, except ..."
  new RegExp(`\\b${OBLIGATION}\\b[^.;,]{0,20}\\b${NOTE}[^.;]{0,20}${CARVE_OUT}`, 'i'),
  new RegExp(`\\b${NOTE}[^.;]{0,20}\\b${OBLIGATION}\\b[^.;]{0,20}${CARVE_OUT}`, 'i'),
  // leaving it out with the note in the middle, or "need not": "leave the note out", "need not add a note"
  new RegExp(`\\bleave\\b[^.;]{0,15}\\b${NOTE}[^.;]{0,10}\\bout\\b`, 'i'),
  new RegExp(`\\bneeds? not\\b[^.;]{0,25}\\b${NOTE}`, 'i'),
  // an excuse said about a note: "optional", "unnecessary", "may skip the note", "fine without"
  new RegExp(`\\b${NOTE}[^.;]{0,60}\\b${EXCUSE}\\b`, 'i'),
  new RegExp(`\\b${EXCUSE}\\b[^.;]{0,40}\\b${NOTE}`, 'i'),
  // an absence offered as the excuse: "no note yet", "without a note ... fine", "except where there is no note"
  new RegExp(`\\b(?:no|without|lacks?) ${NOTE}[^.;]{0,60}\\b(?:yet|${EXCUSE})\\b`, 'i'),
  // ...unless the sentence goes on to say what to do instead: "where no note exists, change the doc"
  new RegExp(
    `\\b(?:except|unless|when|where|if)\\b[^.;]{0,40}\\b(?:no|without) ${NOTE}(?![^.;]{0,60}\\b${DUTY}\\b)`,
    'i',
  ),
]
// A sentence that denies the exemption is the rule itself, not a breach of it.
const DENIES = /\b(?:never|not) (?:a|an) (?:reason|excuse|exemption)\b|\bnever an exemption\b/i
// A negated excuse is the rule, not an exemption: "never skip the note", "a note is not optional".
const NEGATED_EXCUSE =
  /\b(?:never|not|no|cannot|can not|must not|may not)\s+(?:be\s+|simply\s+)?(?:skip|skipped|omit|omitted|optional|exempt|exempted|excused|leave (?:it |them )?out|left out|go without)\b/gi
// A denial that goes on to carve something out is an exemption again: "never skip the note, except ...".
const DENIAL_WITH_CARVE_OUT = new RegExp(
  `${NEGATED_EXCUSE.source}[^.;]{0,60}\\b(?:except|unless|but|other than|apart from)\\b`,
  'i',
)
const sentences = (text) =>
  flat(text)
    .replace(/\bcan't\b/gi, 'can not')
    .replace(/\bwon't\b/gi, 'will not')
    .replace(/n't\b/gi, ' not')
    .split(/(?<=[.!?:;])\s+/)
    .map((sentence) => sentence.trim())
const exemptions = (text) =>
  sentences(text).filter((sentence) => {
    const claim = sentence.replace(NEGATED_EXCUSE, '')
    const carvedOut = DENIAL_WITH_CARVE_OUT.test(sentence) && new RegExp(NOTE, 'i').test(sentence)
    return (EXEMPTION.some((pattern) => pattern.test(claim)) && !DENIES.test(sentence)) || carvedOut
  })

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
      "A module doesn't need a note.",
      "Modules don't require a note.",
      "A new component doesn't need its own note.",
      "You don't have to write a note for a new module.",
      'A note is unnecessary for scripts.',
      'Notes are optional for helpers.',
      'Modules may skip the note.',
      'If a module has no note, there is nothing to update.',
      'A module without a note is fine.',
      'Modules may omit the note.',
      'A note is not mandatory for helpers.',
      'A note is not expected for a script.',
      "Don't bother with a note for a helper.",
      'You can leave out the note for a small component.',
      'A small module can go without a note.',
      'A note is required, but not for scripts.',
      'Every module must have a note, except the generated ones.',
      'Never skip the note, except for scripts.',
      'Never skip the note except in a hurry.',
      'You must not omit a note unless the module is generated.',
      'Do not skip the note unless the change is small.',
      'You may leave the note out.',
      "You needn't add a note.",
    ]) {
      expect(exemptions(sentence), sentence).not.toEqual([])
    }
    for (const sentence of [
      'Having no note is never a reason to skip this.',
      'A shared component always has its own or its group note.',
      'Do not edit a note only to satisfy the check.',
      'This does not need a note update; it needs a reason.',
      "A change that doesn't alter behavior declares it instead.",
      'Never skip the note.',
      'Do not skip the note.',
      'A note is not optional.',
      'Where no note exists, change the doc that describes the behavior.',
      'A change must never go without the note that describes it.',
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
