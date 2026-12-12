import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { readAdapterExports } from './adapterExports.mjs'
import { buildFindings } from './findings.mjs'
import { readRepository } from './reader.mjs'
import { isGenerated, isSourceFile, readSourceImports } from './sourceImports.mjs'

/*
 * The figures decision 0026 gives for the import rules are copied from the scan, so this test reads
 * the real repository the way the scan does and holds the record to it (#1766): a change that moves
 * a count fails here until the record says the new one. Rules whose row counts something else
 * (G9's allowed routes, L1's frameworks, L10's kinds) and the data rules, which need the loaded
 * Payload config, are left to `npm run knowledge:map`.
 */
const root = path.resolve(import.meta.dirname, '../..')
const RECORD = 'docs/architecture/decisions/0026-architecture-model.md'
const repo = readRepository(root)
const sources = readSourceImports(repo)
const findings = buildFindings({
  sources,
  payloadUses: [],
  contentTypes: { nodes: [], edges: [] },
  adapterExports: readAdapterExports(repo),
})
const record = fs.readFileSync(path.join(root, RECORD), 'utf8')

/** The last cell of the record's row for a rule: what it counts today. */
const today = (id) => {
  const row = record.split('\n').find((line) => line.startsWith(`| ${id} `))
  return row.split('|').at(-2).trim()
}
const number = (text, pattern) => Number(text.match(pattern)?.[1])
const IMPORTS = /(\d+) imports/
const FILES = /(\d+)(?: of \d+)? (?:entry |use-case )?files/

describe('the import counts in decision 0026 match the scan', () => {
  it.each(['G6', 'G7', 'G10', 'L3', 'L4', 'L6', 'L7', 'L12'])('%s', (id) => {
    const own = findings.filter((f) => f.rule === id)
    const text = today(id)
    expect(number(text, IMPORTS), text).toBe(own.length)
    expect(number(text, FILES), text).toBe(new Set(own.map((f) => f.file)).size)
  })

  it('L3 names its quick fixes', () => {
    const quick = findings.filter((f) => f.rule === 'L3' && f.quickFix).length
    expect(number(today('L3'), /(\d+) of them are the build guard/)).toBe(quick)
  })

  it('item 14 counts the L12 imports and files', () => {
    const row = record.split('\n').find((line) => line.startsWith('| 14 '))
    const own = findings.filter((f) => f.rule === 'L12')
    expect(number(row, /(\d+) entry files/)).toBe(new Set(own.map((f) => f.file)).size)
    expect(number(row, IMPORTS)).toBe(own.length)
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
