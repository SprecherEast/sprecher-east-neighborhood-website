import { describe, expect, it } from 'vitest'

import {
  RUN_KEEP_DAYS,
  runCutoff,
  runsBehindPublished,
  type StoredRun,
  toExpiredRunIds,
} from './runRetention'

const DAY = 24 * 60 * 60 * 1000
const NOW = Date.parse('2026-12-04T12:00:00.000Z')
const iso = (ms: number) => new Date(ms).toISOString()
const run = (id: number, ageMs: number): StoredRun => ({
  id,
  runId: `run-${id}`,
  storedAt: iso(NOW - ageMs),
})

describe('runCutoff (#1698)', () => {
  it('is 90 days before now', () => {
    expect(RUN_KEEP_DAYS).toBe(90)
    expect(runCutoff(NOW)).toBe(iso(NOW - 90 * DAY))
  })
})

describe('runsBehindPublished (#1698)', () => {
  it('names each run once, and only for an item published now', () => {
    const behind = runsBehindPublished([
      { runId: 'a', published: true },
      { runId: 'a', published: true },
      { runId: 'b', published: false },
    ])
    expect([...behind]).toEqual(['a'])
  })
})

describe('toExpiredRunIds (#1698)', () => {
  it('deletes a run older than 90 days that led to nothing published', () => {
    expect(toExpiredRunIds([run(1, 91 * DAY)], [], NOW)).toEqual([1])
  })

  it('keeps a run younger than 90 days, and one exactly at the edge', () => {
    expect(toExpiredRunIds([run(1, 89 * DAY), run(2, 90 * DAY)], [], NOW)).toEqual([])
  })

  it('keeps an old run behind a published item, whatever its age', () => {
    const outcomes = [{ runId: 'run-1', published: true }]
    expect(toExpiredRunIds([run(1, 400 * DAY)], outcomes, NOW)).toEqual([])
  })

  it('keeps an old run whose item was published after the run ended', () => {
    // The outcome is read at deletion time, so a later publish counts the same way
    const draftThen = [{ runId: 'run-1', published: false }]
    const publishedSince = [...draftThen, { runId: 'run-1', published: true }]
    expect(toExpiredRunIds([run(1, 120 * DAY)], draftThen, NOW)).toEqual([1])
    expect(toExpiredRunIds([run(1, 120 * DAY)], publishedSince, NOW)).toEqual([])
  })

  it('deletes an old run whose items are all unpublished', () => {
    const outcomes = [
      { runId: 'run-1', published: false },
      { runId: 'run-2', published: true },
    ]
    expect(toExpiredRunIds([run(1, 100 * DAY), run(2, 100 * DAY)], outcomes, NOW)).toEqual([1])
  })

  it('keeps a run whose storing date cannot be read', () => {
    expect(toExpiredRunIds([{ id: 1, runId: 'x', storedAt: 'not a date' }], [], NOW)).toEqual([])
  })
})
