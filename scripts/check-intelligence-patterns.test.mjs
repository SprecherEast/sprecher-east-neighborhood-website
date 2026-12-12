import fs from 'node:fs'
import path from 'node:path'

import Ajv2020 from 'ajv/dist/2020.js'
import { afterAll, describe, expect, it } from 'vitest'

import { copyIntelligence, removeCopies, runCheck } from './check-intelligence-harness.mjs'

// The scout's "Patterns" step (#1854): the prompt, schemas and evals that let a report name what
// recurs across its earlier runs. These run the intelligence check on a copy that breaks one part
// at a time, and hold the output schema to the rules the prompt states.

afterAll(removeCopies)

const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'intelligence')
const readSchema = (name) => JSON.parse(fs.readFileSync(path.join(root, 'schemas', name), 'utf8'))

function validator() {
  const ajv = new Ajv2020({ allErrors: true, strict: true })
  for (const name of fs.readdirSync(path.join(root, 'schemas')))
    if (name.endsWith('.schema.json')) ajv.addSchema(readSchema(name))
  return {
    output: ajv.getSchema('https://sprechereast.com/intelligence/schemas/patterns.schema.json'),
    input: ajv.getSchema(
      'https://sprechereast.com/intelligence/schemas/patterns-input.schema.json',
    ),
  }
}

const pattern = {
  subject: 'Felland Road and County Highway T closures',
  kind: 'place',
  runCount: 3,
  firstSeen: '2026-12-08',
  lastSeen: '2026-12-12',
  summary: 'Closures and detours at this junction came up in three runs.',
  evidence: [{ runDate: '2026-12-08', note: 'Closure notice under Updates.' }],
}
const output = (patterns) => ({ ownerOnly: true, patterns })

describe('the patterns output schema', () => {
  const { output: check } = validator()

  it('accepts a pattern seen in at least two runs, and an empty list', () => {
    expect(check(output([pattern])), JSON.stringify(check.errors)).toBe(true)
    expect(check(output([]))).toBe(true)
  })

  it('refuses a pattern from a single run', () => {
    expect(check(output([{ ...pattern, runCount: 1 }]))).toBe(false)
  })

  it('has no way to carry a draft, a title for a post or a trend claim', () => {
    expect(check(output([{ ...pattern, draft: 'A post' }]))).toBe(false)
    expect(check(output([{ ...pattern, bodyMarkdown: 'A post' }]))).toBe(false)
    expect(check({ patterns: [pattern] })).toBe(false)
    expect(check({ ownerOnly: false, patterns: [pattern] })).toBe(false)
  })

  it('keeps the section short: at most five patterns', () => {
    expect(check(output(Array.from({ length: 6 }, () => pattern)))).toBe(false)
  })
})

describe('the patterns input schema', () => {
  const { input: check } = validator()
  const run = { runId: 'a1', startedAt: '2026-12-08T18:00:00-06:00', report: 'Report text' }

  it('takes this run and up to fourteen earlier reports', () => {
    const base = { runDate: '2026-12-12', current: [], earlierRuns: [run] }
    expect(check(base), JSON.stringify(check.errors)).toBe(true)
    expect(check({ ...base, earlierRuns: Array.from({ length: 15 }, () => run) })).toBe(false)
  })
})

describe('the intelligence check and the patterns step', () => {
  const run = (changes) => runCheck(copyIntelligence(changes))
  const out = (r) => r.stdout + r.stderr

  it('passes as shipped', () => {
    const r = run({})
    expect(r.status, out(r)).toBe(0)
    expect(out(r)).toMatch(/1 report steps/)
  })

  it('fails when the prompt is missing a section every prompt needs', () => {
    const r = run({
      'prompts/patterns.md': (text) => text.replace(/^## Untrusted content$/m, '## Other'),
    })
    expect(r.status).toBe(1)
    expect(out(r)).toContain('Untrusted content')
  })

  it('fails when the prompt names a field the schemas do not have', () => {
    const r = run({
      'prompts/patterns.md': (text) => `${text}\nAlso fill \`$.patterns[].draft\`.\n`,
    })
    expect(r.status).toBe(1)
    expect(out(r)).toContain('patterns[].draft')
  })

  it('fails when an eval grader names a field the output does not have', () => {
    const r = run({
      'evals/patterns.yaml': (text) => text.replace('$.patterns[].subject', '$.patterns[].draft'),
    })
    expect(r.status).toBe(1)
    expect(out(r)).toContain('grader field')
  })

  it('fails when an eval case gives no earlier runs field', () => {
    const r = run({
      'evals/patterns.yaml': (text) => text.replace(/earlierRuns:/, 'earlier:'),
    })
    expect(r.status).toBe(1)
  })

  it('fails when the pipeline names the step but its prompt is gone', () => {
    const dir = copyIntelligence()
    fs.rmSync(path.join(dir, 'prompts/patterns.md'))
    const r = runCheck(dir)
    expect(r.status).toBe(1)
    expect(out(r)).toContain('missing (stage patterns)')
  })
})
