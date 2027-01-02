// The off-site backup's alert (#2287): a real problem emails the owner, a repeat of what he knows doesn't.
import { execFileSync } from 'node:child_process'

import { describe, expect, it, vi } from 'vitest'

import { alreadyTold, BUDGET_MS, CALL_MS, decide, reader, REMIND_HOURS } from './backup-alert.mjs'
import { TITLES } from './backup-watch.mjs'

const NOW = new Date('2027-01-02T12:00:00Z')
const PROBLEMS = Object.entries(TITLES).filter(([key]) => key !== 'fine')

/** A finished run `hours` ago: healthy, one that told the owner `title`, or one that found it and stayed quiet. */
const run = (hours, conclusion, jobs) => ({
  created_at: new Date(NOW.getTime() - hours * 3_600_000).toISOString(),
  conclusion,
  jobs: [{ name: 'Ask the website', conclusion: 'success' }, ...jobs],
})
const healthy = (hours) => run(hours, 'success', [{ name: TITLES.noAnswer, conclusion: 'skipped' }])
const told = (hours, title) => run(hours, 'failure', [{ name: title, conclusion: 'failure' }])
const quiet = (hours, title) => run(hours, 'success', [{ name: title, conclusion: 'success' }])
const known = (title, runs) => alreadyTold(title, runs, ({ jobs }) => jobs, NOW)

describe('alreadyTold', () => {
  it('is false when the last run was healthy, or there is none', () => {
    expect(known(TITLES.failed, [])).toBe(false)
    expect(known(TITLES.failed, [healthy(4), healthy(8)])).toBe(false)
  })

  it('is true while the same problem lasts, also through runs that stayed quiet', () => {
    expect(known(TITLES.failed, [told(4, TITLES.failed)])).toBe(true)
    expect(known(TITLES.failed, [quiet(4, TITLES.failed), told(8, TITLES.failed)])).toBe(true)
  })

  it('is false for a different problem, and for one that came back after a healthy run', () => {
    expect(known(TITLES.failed, [told(4, TITLES.noAnswer)])).toBe(false)
    expect(known(TITLES.failed, [healthy(4), told(8, TITLES.failed)])).toBe(false)
  })

  it('counts a run as healthy when a fresh runner got through', () => {
    expect(known(TITLES.noAnswer, [quiet(4, TITLES.fine), told(8, TITLES.noAnswer)])).toBe(false)
  })

  it(`reminds him of an unchanged problem after ${REMIND_HOURS} hours`, () => {
    const before = (hours) => [quiet(4, TITLES.failed), told(hours, TITLES.failed)]
    expect(known(TITLES.failed, before(REMIND_HOURS - 0.1))).toBe(true)
    expect(known(TITLES.failed, before(REMIND_HOURS + 0.1))).toBe(false)
  })

  it('does not take a run that broke for a healthy one, or for having told him', () => {
    expect(known(TITLES.failed, [run(4, 'failure', []), told(8, TITLES.failed)])).toBe(true)
    expect(known(TITLES.failed, [run(4, 'failure', [])])).toBe(false)
  })
})

describe('reader', () => {
  const told = (api) => () =>
    alreadyTold(TITLES.failed, [run(4, 'success', [])], () => api('jobs'), NOW)

  it('limits each call, and accepts a long answer', () => {
    const gh = vi.fn(() => '{"jobs":[]}')
    expect(reader('o/r', { run: gh })('runs/1/jobs')).toEqual({ jobs: [] })
    const [command, args, options] = gh.mock.calls[0]
    expect([command, ...args]).toEqual(['gh', 'api', 'repos/o/r/actions/runs/1/jobs'])
    expect(options.timeout).toBeLessThanOrEqual(CALL_MS)
    expect(options.maxBuffer).toBeGreaterThan(10_000_000)
  })

  it('alerts when GitHub hangs', () => {
    const hang = (_command, _args, { timeout }) =>
      execFileSync(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], {
        timeout: Math.min(timeout, 300),
        killSignal: 'SIGKILL',
      })
    expect(decide(TITLES.failed, told(reader('o/r', { run: hang }))).alert).toBe(true)
  })

  it('alerts when many slow calls use up the time, without asking again', () => {
    let time = 0
    const gh = vi.fn(() => '[]')
    const api = reader('o/r', { run: gh, clock: () => time })
    time = BUDGET_MS
    expect(decide(TITLES.failed, told(api)).alert).toBe(true)
    expect(gh).not.toHaveBeenCalled()
  })
})

describe('decide', () => {
  it('stays quiet when a second look found the backup fine, without reading the earlier runs', () => {
    const asked = vi.fn()
    expect(decide(TITLES.fine, asked).alert).toBe(false)
    expect(asked).not.toHaveBeenCalled()
  })

  it.each(PROBLEMS)('alerts on a new problem (%s) and names it', (_, title) => {
    const { alert, line } = decide(title, () => false)
    expect(alert).toBe(true)
    expect(line).toMatch(/^::error title=Website backup::/)
    expect(line).toContain(title)
  })

  it('warns without an email about a problem he was told of', () => {
    const { alert, line } = decide(TITLES.failed, () => true)
    expect(alert).toBe(false)
    expect(line).toMatch(/^::warning /)
  })

  it('alerts when the earlier runs cannot be read, and on a result it does not know', () => {
    const unreadable = () => {
      throw new Error('HTTP 503')
    }
    expect(decide(TITLES.failed, unreadable).alert).toBe(true)
    expect(decide('', () => false).alert).toBe(true)
  })
})
