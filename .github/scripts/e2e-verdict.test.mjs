import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import yaml from 'js-yaml'
import { describe, expect, it } from 'vitest'

import { verdict } from './e2e-verdict.mjs'

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const { jobs } = yaml.load(fs.readFileSync(path.join(ROOT, '.github/workflows/ci.yml'), 'utf8'))

/** Every result GitHub gives a job another one needs, and what a missing answer looks like */
const RESULTS = ['success', 'failure', 'cancelled', 'skipped', '', undefined]

describe('verdict: what "End-to-end tests" reports', () => {
  it('passes when the tests were due and every part passed', () => {
    expect(verdict({ gate: 'success', run: 'true', flows: 'success' }).ok).toBe(true)
  })

  it('passes when the gate says the tests are not due', () => {
    expect(verdict({ gate: 'success', run: 'false', flows: 'skipped' }).ok).toBe(true)
  })

  it.each(RESULTS.filter((result) => result !== 'success'))(
    'fails when the tests were due and the parts ended as %j',
    (flows) => {
      const answer = verdict({ gate: 'success', run: 'true', flows })
      expect(answer.ok).toBe(false)
      expect(answer.message).toContain(flows || 'no result')
    },
  )

  it('fails for every other combination', () => {
    const passing = []
    for (const gate of RESULTS)
      for (const run of ['true', 'false', '', undefined])
        for (const flows of RESULTS)
          if (verdict({ gate, run, flows }).ok) passing.push([gate, run, flows])
    expect(passing).toEqual([
      ['success', 'true', 'success'],
      ['success', 'false', 'skipped'],
    ])
  })
})

describe('ci.yml: the jobs behind "End-to-end tests"', () => {
  const { 'e2e-gate': gate, 'e2e-flows': flows, e2e: check } = jobs

  it('keeps one check with that name, and no part shares it', () => {
    const named = Object.values(jobs).filter((job) => job.name === 'End-to-end tests')
    expect(named).toEqual([check])
    expect(check.strategy).toBeUndefined()
  })

  it('always reports, from the results of the gate and of every part', () => {
    expect(check.if).toBe('always()')
    expect(check.needs).toEqual(['e2e-gate', 'e2e-flows'])
    expect(check.steps.at(-1)).toMatchObject({
      run: 'node .github/scripts/e2e-verdict.mjs',
      env: {
        GATE_RESULT: '${{ needs.e2e-gate.result }}',
        RUN: '${{ needs.e2e-gate.outputs.run }}',
        FLOWS_RESULT: '${{ needs.e2e-flows.result }}',
      },
    })
  })

  it('lets nothing turn a failed part into a pass', () => {
    for (const job of [gate, flows, check]) {
      expect(job['continue-on-error']).toBeUndefined()
      for (const step of job.steps) expect(step['continue-on-error']).toBeUndefined()
    }
  })

  it('runs every shard to its end, and passes Playwright the same number of shards', () => {
    const { shard } = flows.strategy.matrix
    expect(flows.strategy['fail-fast']).toBe(false)
    expect(shard).toEqual(shard.map((_, i) => i + 1))
    const step = flows.steps.find((s) => s.run?.includes('playwright test'))
    expect(step.run).toBe(
      'npx playwright test --shard=${{ matrix.shard }}/${{ strategy.job-total }}',
    )
  })

  it('runs in the image of the installed Playwright version, and installs no browser', () => {
    expect(gate.outputs.playwright).toBe('${{ steps.gate.outputs.playwright }}')
    expect(flows.container.image).toBe(
      'mcr.microsoft.com/playwright:v${{ needs.e2e-gate.outputs.playwright }}-resolute',
    )
    expect(flows.steps.some((s) => /playwright install|apt/.test(s.run ?? ''))).toBe(false)
  })

  it('gives each job only the token rights it needs', () => {
    expect(gate.permissions).toEqual({ contents: 'read', 'pull-requests': 'read' })
    expect(flows.permissions).toEqual({ contents: 'read' })
    expect(check.permissions).toEqual({ contents: 'read' })
  })
})
