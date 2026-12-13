import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { AREAS } from '../architecture/vocabulary.mjs'

/*
 * Decision 0026 is an index: each area's changes and progress live in its own file under
 * 0026-areas/, which the record lists once in section 3.4, so pull requests that refactor different
 * areas never edit the same lines (the owner's decision of 2026-12-13, #1962).
 */
const root = path.resolve(import.meta.dirname, '../..')
const decisions = path.join(root, 'docs/architecture/decisions')
const folder = path.join(decisions, '0026-areas')
const record = fs.readFileSync(path.join(decisions, '0026-architecture-model.md'), 'utf8')
const files = fs.readdirSync(folder).filter((name) => name !== 'README.md')
const ENTRY = /^- \*\*Amended:\*\* (\d{4}-\d{2}-\d{2})\b.*#\d+/

const section34 = record.slice(
  record.indexOf("#### 3.4 Each area's file"),
  record.indexOf('### 4. Naming and labelling'),
)
const listed = [...section34.matchAll(/\]\(0026-areas\/([a-z-]+\.md)\)/g)].map((m) => m[1])

describe('decision 0026, area by area', () => {
  it('has one file per business area and one for the shared code', () => {
    expect(files.sort()).toEqual([...AREAS.map((a) => `${a.folder}.md`), 'shared.md'].sort())
  })

  it('lists every area file exactly once in section 3.4, and nothing else', () => {
    expect(listed.sort()).toEqual(files.sort())
  })

  it('keeps no dated entry in the record, only the line that points at the folder', () => {
    const amended = record.split('\n').filter((line) => line.startsWith('- **Amended:**'))
    expect(amended).toHaveLength(1)
    expect(amended[0]).toContain('0026-areas/')
    expect(amended[0]).not.toMatch(ENTRY)
  })

  it.each(files)('%s: every entry is dated and names its issue, oldest first', (name) => {
    const text = fs.readFileSync(path.join(folder, name), 'utf8')
    expect(text).toMatch(/^# Decision 0026: \S/)
    expect(text).toContain('](../0026-architecture-model.md)')
    const changes = text.slice(text.indexOf('## Changes'))
    const lines = changes.split('\n').filter((line) => line.startsWith('- '))
    for (const line of lines) expect(line, 'shape: see 0026-areas/README.md').toMatch(ENTRY)
    const dates = lines.map((line) => line.match(ENTRY)[1])
    const outOfOrder = dates.filter((d, i) => i > 0 && d < dates[i - 1])
    expect(outOfOrder, 'add new entries at the end').toEqual([])
  })
})
