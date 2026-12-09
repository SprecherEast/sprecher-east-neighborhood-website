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
 * bulk suppressions), so today's known breaks count on both sides.
 */
const root = path.resolve(import.meta.dirname, '../..')
const pairs = (list) => [...new Set(list)].sort()

let scan
let lint

beforeAll(async () => {
  const repository = readRepository(root)
  const sources = readSourceImports(repository)
  const files = sources.map((s) => s.file)
  scan = pairs(
    sources.flatMap(({ file, imports }) =>
      imports.flatMap((imported) => {
        const fact = importFact(file, imported)
        return fact ? rulesBroken(fact).map((r) => `${file} ${r.id}`) : []
      }),
    ),
  ).filter((pair) => LINT_RULES.includes(pair.split(' ')[1]))

  const eslint = new ESLint({
    cwd: root,
    ruleFilter: ({ ruleId }) => ruleId === 'boundaries/dependencies',
  })
  const results = await eslint.lintFiles(files)
  lint = pairs(
    results.flatMap((result) => {
      const file = path.relative(root, result.filePath)
      return result.messages
        .filter((m) => m.ruleId === 'boundaries/dependencies')
        .flatMap((m) => (m.message.match(/\b[GL]\d{1,2}\b/g) ?? []).map((id) => `${file} ${id}`))
    }),
  ).filter((pair) => LINT_RULES.includes(pair.split(' ')[1]))
}, 300_000)

describe('lint and the system map scan', () => {
  it('flag the same files for every import rule lint enforces', () => {
    const onlyLint = lint.filter((pair) => !scan.includes(pair))
    const onlyScan = scan.filter((pair) => !lint.includes(pair))
    expect({ onlyLint, onlyScan }).toEqual({ onlyLint: [], onlyScan: [] })
  })

  it('both see breaks, so the comparison is not empty by accident', () => {
    expect(scan.length).toBeGreaterThan(0)
  })
})
