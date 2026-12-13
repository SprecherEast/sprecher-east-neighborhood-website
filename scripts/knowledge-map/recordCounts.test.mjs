import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { readRepository } from './reader.mjs'
import { isGenerated, isSourceFile, readSourceImports } from './sourceImports.mjs'

/*
 * Decision 0026 says what the scan counts for each rule, never how many it finds today: the live
 * counts are generated, in the catalog's "To remove (decision 0026)" section, which git never
 * commits (#1581). A count typed into the record went stale with every refactoring pull request and
 * made parallel ones conflict on the same lines (#1955), so this test keeps the record free of them.
 */
const root = path.resolve(import.meta.dirname, '../..')
const RECORD = 'docs/architecture/decisions/0026-architecture-model.md'
const repo = readRepository(root)
const record = fs.readFileSync(path.join(root, RECORD), 'utf8')

/**
 * What a count cell may hold besides words: code, an issue (`#1955`), a rule (`G5`), an item or a
 * section (`item 6`, `1.7`) and a decision (`decision 0002`). Any other digit is a count.
 */
const REFERENCE =
  /`[^`]*`|#\d+|\b[GLD]\d+\b|\bitems? \d+(?:(?:, | and )\d+)*|\b\d+\.\d+\b|\bdecision \d+/g
const countIn = (cell) => cell.replace(REFERENCE, '').match(/\d+/)?.[0]
const cells = (row) =>
  row
    .split('|')
    .slice(1, -1)
    .map((cell) => cell.trim())
const lines = record.split('\n')
const section = (from, to) => lines.slice(lines.indexOf(from), lines.indexOf(to))

// Section 2: the last column of every rule says what the scan counts
const ruleCells = lines
  .filter((line) => /^\| [GLD]\d+ +\|/.test(line))
  .map((row) => [cells(row)[0], cells(row).at(-1)])
// Section 3.1: what and where, with progress as a status; the last column is the size estimate
const removeCells = section('#### 3.1 To remove: connections that exist and should not', '#### 3.2')
  .filter((line) => /^\| \d+ +\|/.test(line))
  .flatMap((row) =>
    cells(row)
      .slice(1, -1)
      .map((cell) => [`item ${cells(row)[0]}`, cell]),
  )

describe('decision 0026 states no live count', () => {
  it('finds the rule tables and the to-remove table', () => {
    expect(ruleCells.length).toBeGreaterThan(20)
    expect(removeCells.length).toBeGreaterThan(80)
  })

  it.each([...ruleCells, ...removeCells])('%s: %s', (_where, cell) => {
    expect(countIn(cell)).toBeUndefined()
  })

  it('points at the generated counts', () => {
    expect(record).toContain('docs/knowledge/catalog.md')
  })
})

// A committed generated file can be edited by hand, and the scan skips it: it must import nothing,
// so skipping it can never hide a violation
describe('the committed source files the scan skips as generated', () => {
  const ignored = new Set(repo.ignored)
  const committed = repo.files.filter(
    (file) => isSourceFile(file) && !ignored.has(file) && isGenerated(repo.read(file) ?? ''),
  )

  it('are known', () => {
    expect(committed).toEqual(['src/modules/agents/domain/publishRule.generated.ts'])
  })

  it.each(committed)('%s imports nothing', (file) => {
    expect(repo.read(file)).not.toMatch(/^\s*(import\b|export\b[^\n]*\bfrom\b)|\bimport\(/m)
  })
})
