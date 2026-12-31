import path from 'node:path'

import { ESLint } from 'eslint'
import { beforeAll, describe, expect, it } from 'vitest'

import { readRepository } from '../knowledge-map/reader.mjs'
import { readSourceImports } from '../knowledge-map/sourceImports.mjs'
import { LINT_RULES } from './lintRules.mjs'
import { importFact, rulesBroken } from './model.mjs'

/*
 * Lint and the system map read the same model, but each writes its own test of a connection: the
 * lint as eslint-plugin-boundaries policies, the scan as the model's matchers. This test runs both
 * on the real `src/` and fails when they flag different files for any import rule lint enforces, so
 * the two can't drift (#1820). The lint run ignores the baseline (ESLint's Node API never applies
 * bulk suppressions), so any break the baseline holds counts on both sides.
 */
const root = path.resolve(import.meta.dirname, '../..')
const pairs = (list) => [...new Set(list)].sort()

/** The rule ids each side reports for one file's imports. */
const scanIds = ({ file, imports }) =>
  imports.flatMap((imported) => {
    const fact = importFact(file, imported)
    return fact ? rulesBroken(fact).map((r) => r.id) : []
  })
const lintIds = (results) =>
  results.flatMap((result) =>
    result.messages
      .filter((m) => m.ruleId === 'boundaries/dependencies')
      .flatMap((m) => m.message.match(/\b[GL]\d{1,2}\b/g) ?? []),
  )

let eslint
let files
let linted
let scan
let lint

beforeAll(async () => {
  const repository = readRepository(root)
  const sources = readSourceImports(repository)
  files = sources.map((s) => s.file)
  scan = pairs(
    sources.flatMap((source) => scanIds(source).map((id) => `${source.file} ${id}`)),
  ).filter((pair) => LINT_RULES.includes(pair.split(' ')[1]))

  eslint = new ESLint({
    cwd: root,
    ruleFilter: ({ ruleId }) => ruleId === 'boundaries/dependencies',
  })
  const results = await eslint.lintFiles(files)
  linted = results.length
  lint = pairs(
    results.flatMap((result) => {
      const file = path.relative(root, result.filePath)
      return lintIds([result]).map((id) => `${file} ${id}`)
    }),
  ).filter((pair) => LINT_RULES.includes(pair.split(' ')[1]))
}, 300_000)

describe('lint and the system map scan', () => {
  // With no real break left, two empty lists would agree even if nothing had been read.
  it('both read the real `src/`: there are sources, and lint answered for each', () => {
    expect(files.length).toBeGreaterThan(0)
    expect(linted).toBe(files.length)
  })

  it('flag the same files for every import rule lint enforces', () => {
    const onlyLint = lint.filter((pair) => !scan.includes(pair))
    const onlyScan = scan.filter((pair) => !lint.includes(pair))
    expect({ onlyLint, onlyScan }).toEqual({ onlyLint: [], onlyScan: [] })
  })

  // The real `src/` may hold no break at all, so each side is shown one of its own.
  it('both see a planted break, so an empty comparison is not empty by accident', async () => {
    const file = 'src/modules/news/domain/planted.ts'
    const text = "import { createHash } from 'node:crypto'\n"
    const { read } = readRepository(root)
    const [planted] = readSourceImports({
      files: ['tsconfig.json', file],
      read: (name) => (name === file ? text : read(name)),
    })
    expect(scanIds(planted)).toContain('L1')
    expect(lintIds(await eslint.lintText(text, { filePath: file }))).toContain('L1')
  })
})
