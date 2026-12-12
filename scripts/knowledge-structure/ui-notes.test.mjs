import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { describes, parseKnowledgeMap } from '../agent-context-maps.mjs'
import { isTestFile } from '../behavior-change.mjs'

const ROOT = path.resolve(import.meta.dirname, '../..')
const UI = 'src/platform/ui'
const SIGNPOST = `${UI}/README.md`
const read = (file) => readFileSync(path.join(ROOT, file), 'utf8')
const entries = parseKnowledgeMap(read('docs/knowledge/map.json'))

/** Every file under the UI folder that is not a test, as repository paths. */
function uiFiles(dir = UI) {
  return readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((item) => {
    const file = `${dir}/${item.name}`
    if (item.isDirectory()) return item.name === '__snapshots__' ? [] : uiFiles(file)
    return isTestFile(file) ? [] : [file]
  })
}

const ownersOf = (file) => entries.filter((entry) => describes(entry, file)).map((e) => e.source)
const isComponent = (file) =>
  path.posix.dirname(file) === UI &&
  /^[A-Z][A-Za-z]*(\.client)?\.tsx$/.test(path.posix.basename(file))

describe('the UI kit notes', () => {
  it('give every file of the UI folder exactly one note', () => {
    const owners = uiFiles().map((file) => [file, ownersOf(file)])
    expect(owners.filter(([, notes]) => notes.length !== 1)).toEqual([])
  })

  it('give every component a note of its own, not the signpost', () => {
    const components = uiFiles().filter(isComponent)
    expect(components.length).toBeGreaterThan(40)
    const shared = components.filter((file) => ownersOf(file)[0] === SIGNPOST)
    expect(shared).toEqual([])
  })

  it('keep each component note a feature note in a folder of its own', () => {
    const notes = entries.map((e) => e.source).filter((n) => n.startsWith(`${UI}/`))
    for (const note of notes.filter((n) => n !== SIGNPOST)) {
      expect(read(note), note).toMatch(/^type: feature$/m)
    }
    const folders = notes.map((n) => path.posix.dirname(n))
    expect(new Set(folders).size).toBe(folders.length)
  })

  it('point the signpost and the component set page at the generated index', () => {
    expect(read(SIGNPOST)).toContain('docs/knowledge/index.md')
    expect(read('docs/ui/component-set.md')).toContain('knowledge/index.md')
    const index = read('docs/knowledge/index.md')
    for (const entry of entries.filter((e) => e.source.startsWith(`${UI}/`))) {
      expect(index, entry.source).toContain(`(../../${entry.source})`)
    }
  })
})
