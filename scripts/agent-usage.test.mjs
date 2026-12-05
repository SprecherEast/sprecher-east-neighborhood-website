import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

import {
  budgetStatus,
  collectResponses,
  newTokens,
  readLedger,
  report,
  totalsFromResponses,
  totalsFromTranscript,
  usageWarning,
  writeRun,
} from './agent-usage.mjs'

const line = (id, model, usage, extra = {}) =>
  JSON.stringify({ type: 'assistant', message: { id, model, usage }, ...extra })

const USAGE = {
  input_tokens: 10,
  output_tokens: 5,
  cache_creation_input_tokens: 100,
  cache_read_input_tokens: 1000,
}

const dirs = []
const tempDir = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-usage-'))
  dirs.push(dir)
  return dir
}
afterEach(() => {
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

describe('totalsFromTranscript', () => {
  it('adds the usage of each response once per model', () => {
    const text = [
      line('a', 'opus', USAGE),
      line('b', 'sonnet', { ...USAGE, output_tokens: 7 }),
      line('c', 'opus', USAGE),
    ].join('\n')
    expect(totalsFromTranscript(text)).toEqual({
      opus: { input: 20, output: 10, cacheWrite: 200, cacheRead: 2000, requests: 2 },
      sonnet: { input: 10, output: 7, cacheWrite: 100, cacheRead: 1000, requests: 1 },
    })
  })

  it('takes the largest value of each field for one response written over several lines', () => {
    const text = [
      line('a', 'opus', { ...USAGE, output_tokens: 1 }),
      line('a', 'opus', { ...USAGE, output_tokens: 900 }),
      line('a', 'opus', { ...USAGE, output_tokens: 3 }),
    ].join('\n')
    expect(totalsFromTranscript(text).opus).toMatchObject({ output: 900, input: 10, requests: 1 })
  })

  it('counts a response once across files that share the collector', () => {
    const responses = collectResponses(line('a', 'opus', USAGE))
    collectResponses([line('a', 'opus', USAGE), line('b', 'opus', USAGE)].join('\n'), responses)
    expect(totalsFromResponses(responses).opus.requests).toBe(2)
  })

  it('counts a response split over several lines once (same message id)', () => {
    const text = [line('a', 'opus', USAGE), line('a', 'opus', USAGE)].join('\n')
    expect(totalsFromTranscript(text).opus.requests).toBe(1)
    expect(totalsFromTranscript(text).opus.input).toBe(10)
  })

  it('skips user lines, lines without usage, broken lines and synthetic messages', () => {
    const text = [
      JSON.stringify({ type: 'user', message: { usage: USAGE } }),
      JSON.stringify({ type: 'assistant', message: { id: 'x', model: 'opus' } }),
      '{ not json',
      line('s', '<synthetic>', USAGE),
      '',
    ].join('\n')
    expect(totalsFromTranscript(text)).toEqual({})
  })
})

describe('newTokens', () => {
  it('counts input, cache writes and output, not cache reads', () => {
    expect(newTokens({ opus: { input: 1, output: 2, cacheWrite: 3, cacheRead: 100 } })).toBe(6)
    expect(newTokens({})).toBe(0)
  })
})

describe('the ledger', () => {
  it('keeps one line per run, replaced as the run grows', () => {
    const file = path.join(tempDir(), 'state', 'agent-usage.jsonl')
    const at = { now: new Date('2026-12-03T00:00:00Z') }
    writeRun(file, { tool: 't', run: 'r1', end: '2026-12-01T00:00:00Z', models: {} }, at)
    writeRun(file, { tool: 't', run: 'r2', end: '2026-12-02T00:00:00Z', models: {} }, at)
    writeRun(file, { tool: 't', run: 'r1', end: '2026-12-03T00:00:00Z', models: {} }, at)
    expect(readLedger(file).map((r) => [r.run, r.end])).toEqual([
      ['r2', '2026-12-02T00:00:00Z'],
      ['r1', '2026-12-03T00:00:00Z'],
    ])
  })

  it('drops runs older than the window it keeps', () => {
    const file = path.join(tempDir(), 'agent-usage.jsonl')
    writeRun(file, { tool: 't', run: 'old', end: '2026-01-01T00:00:00Z', models: {} })
    writeRun(
      file,
      { tool: 't', run: 'new', end: '2026-12-05T00:00:00Z', models: {} },
      { now: new Date('2026-12-05T00:00:00Z') },
    )
    expect(readLedger(file).map((r) => r.run)).toEqual(['new'])
  })

  it('reads a missing or broken ledger as empty, skipping malformed lines so recording goes on', () => {
    const dir = tempDir()
    expect(readLedger(path.join(dir, 'none.jsonl'))).toEqual([])
    const file = path.join(dir, 'bad.jsonl')
    fs.writeFileSync(
      file,
      [
        'nope',
        '{"run":"ok","end":"2026-12-01T00:00:00Z","models":{}}',
        '{"run":"null-models","end":"2026-12-01T00:00:00Z","models":null}',
        '{"run":"no-end","models":{}}',
        '{"run":"bad-model","end":"2026-12-01T00:00:00Z","models":{"opus":null}}',
      ].join('\n'),
    )
    expect(readLedger(file).map((r) => r.run)).toEqual(['ok'])
  })

  it('never writes through a symlink planted at the ledger', () => {
    const dir = tempDir()
    const target = path.join(dir, 'target.txt')
    fs.writeFileSync(target, 'keep')
    const file = path.join(dir, 'agent-usage.jsonl')
    fs.symlinkSync(target, file)
    writeRun(file, { tool: 't', run: 'r', end: '2026-12-01T00:00:00Z', models: {} })
    expect(fs.readFileSync(target, 'utf8')).toBe('keep')
    expect(fs.lstatSync(file).isSymbolicLink()).toBe(false)
  })
})

describe('budgetStatus and usageWarning', () => {
  const budget = { newTokensPerRun: 100, newTokensPerWeek: 250 }
  const now = new Date('2026-12-05T12:00:00Z')
  const run = (id, tokens, end = '2026-12-05T11:00:00Z') => ({
    tool: 't',
    run: id,
    end,
    models: { opus: { input: tokens, output: 0, cacheWrite: 0, cacheRead: 0, requests: 1 } },
  })

  it('sums this run and the runs of the last seven days', () => {
    const ledger = [run('a', 100), run('b', 50, '2026-11-20T00:00:00Z'), run('me', 10)]
    const status = budgetStatus({ run: run('me', 120), ledger, budget, now })
    expect(status).toMatchObject({
      runTokens: 120,
      weekTokens: 220,
      runOver: true,
      weekOver: false,
    })
  })

  it('warns once per limit, saying what went over and where the budget is set', () => {
    const over = { runTokens: 120, weekTokens: 300, runOver: true, weekOver: true, budget }
    const first = usageWarning(over, {})
    expect(first.message).toMatch(/run/)
    expect(first.message).toMatch(/week/)
    expect(first.message).toContain('scripts/agent-usage-budget.json')
    expect(first.warned).toEqual({ run: true, week: true })
    expect(usageWarning(over, first.warned).message).toBeNull()
  })

  it('treats a missing limit as no limit, so the run is still recorded', () => {
    const ledger = [run('a', 100)]
    for (const missing of [null, undefined, {}, { newTokensPerRun: null }]) {
      const status = budgetStatus({ run: run('me', 120), ledger, budget: missing, now })
      expect(status).toMatchObject({ runTokens: 120, runOver: false, weekOver: false })
      expect(usageWarning(status, {}).message).toBeNull()
    }
  })

  it('says nothing under budget', () => {
    const under = { runTokens: 1, weekTokens: 1, runOver: false, weekOver: false, budget }
    expect(usageWarning(under, {}).message).toBeNull()
  })
})

describe('report', () => {
  it('lists the week by run with the models used, and the totals against the budget', () => {
    const ledger = [
      {
        tool: 'claude-code',
        run: 'abcdef123456',
        end: '2026-12-05T10:00:00Z',
        subagents: 2,
        models: {
          opus: { input: 1000, output: 500, cacheWrite: 500, cacheRead: 9000, requests: 3 },
        },
      },
    ]
    const text = report({
      ledger,
      budget: { newTokensPerRun: 100, newTokensPerWeek: 5000 },
      now: new Date('2026-12-05T12:00:00Z'),
    })
    expect(text).toContain('abcdef12')
    expect(text).toContain('opus')
    expect(text).toMatch(/2,000/)
    expect(text).toMatch(/over the run budget/)
    expect(text).toMatch(/2,000 of 5,000/)
  })
})
