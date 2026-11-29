import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

const ROOT = path.resolve(import.meta.dirname, '..')
const read = (file) => readFileSync(path.join(ROOT, file), 'utf8')

const DEV_DOCS = 'docs/guidelines/development-docs.md'
const COMPONENT_SET = 'docs/ui/component-set.md'
const DEV_DOCS_LINK = 'development-docs.md#documentation-follows-behavior'
const COMPONENT_LINK = 'component-set.md#rules-every-component-follows'

/** Every markdown file a worker reads while writing code or a note, from a clean checkout. */
function markdownIn(dir) {
  return readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((item) => {
    const file = `${dir}/${item.name}`
    if (item.isDirectory()) return markdownIn(file)
    return item.name.endsWith('.md') ? [file] : []
  })
}
const instructions = [
  ...markdownIn('.agents/skills'),
  ...markdownIn('docs/guidelines'),
  ...markdownIn('docs/ui'),
  'docs/knowledge/note-template.md',
  '.github/pull_request_template.md',
]
const flat = (text) => text.replace(/\s+/g, ' ')

describe('the note and component-note process', () => {
  it('never says a module or component without a note needs none', () => {
    const saysNone =
      /\bno note\b[^.]{0,40}\bneeds? none\b|\bneeds? no note\b|\bnote is not (needed|required)\b/i
    const offenders = instructions.filter((file) => saysNone.test(flat(read(file))))
    expect(offenders).toEqual([])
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
