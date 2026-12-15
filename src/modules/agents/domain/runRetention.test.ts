import { describe, expect, it } from 'vitest'

import {
  keeperMark,
  stickyMark,
  publishedItemsByRun,
  RUN_KEEP_DAYS,
  runCutoff,
  runsBehindPublished,
  type StoredRun,
  toExpiredRunIds,
} from './runRetention'

const DAY = 24 * 60 * 60 * 1000
// Long after the run log started recording links, so only age and keepers decide
const NOW = Date.parse('2028-06-01T12:00:00.000Z')
/** When the site started recording links, as the adapter reads it. */
const SINCE = '2026-12-06T00:00:00.000Z'
const iso = (ms: number) => new Date(ms).toISOString()
const run = (n: number, ageMs: number): StoredRun => ({
  id: String(n),
  runId: `run-${n}`,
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
    expect(toExpiredRunIds([run(1, 91 * DAY)], [], NOW, SINCE)).toEqual(['1'])
  })

  it('keeps a run younger than 90 days, and one exactly at the edge', () => {
    expect(toExpiredRunIds([run(1, 89 * DAY), run(2, 90 * DAY)], [], NOW, SINCE)).toEqual([])
  })

  it('keeps an old run behind a published item, whatever its age', () => {
    const outcomes = [{ runId: 'run-1', published: true }]
    expect(toExpiredRunIds([run(1, 400 * DAY)], outcomes, NOW, SINCE)).toEqual([])
  })

  it('keeps an old run whose item was published after the run ended', () => {
    // The outcome is read at deletion time, so a later publish counts the same way
    const draftThen = [{ runId: 'run-1', published: false }]
    const publishedSince = [...draftThen, { runId: 'run-1', published: true }]
    expect(toExpiredRunIds([run(1, 120 * DAY)], draftThen, NOW, SINCE)).toEqual(['1'])
    expect(toExpiredRunIds([run(1, 120 * DAY)], publishedSince, NOW, SINCE)).toEqual([])
  })

  it('deletes an old run whose items are all unpublished', () => {
    const outcomes = [
      { runId: 'run-1', published: false },
      { runId: 'run-2', published: true },
    ]
    expect(toExpiredRunIds([run(1, 100 * DAY), run(2, 100 * DAY)], outcomes, NOW, SINCE)).toEqual([
      '1',
    ])
  })

  it('keeps an old run already marked a keeper, though nothing behind it is published now', () => {
    // Its item was published once and later unpublished or deleted
    const keeper = { ...run(1, 300 * DAY), isKeeper: true }
    expect(toExpiredRunIds([keeper], [{ runId: 'run-1', published: false }], NOW, SINCE)).toEqual(
      [],
    )
  })

  it('never deletes a run stored before links were recorded, however old', () => {
    const since = Date.parse(SINCE)
    const before = { id: '1', runId: 'old', storedAt: iso(since - 1) }
    const after = { id: '2', runId: 'new', storedAt: iso(since + DAY) }
    expect(toExpiredRunIds([before, after], [], since + 400 * DAY, SINCE)).toEqual(['2'])
  })

  it('deletes nothing when it is unknown since when links were recorded', () => {
    expect(toExpiredRunIds([run(1, 91 * DAY)], [], NOW, null)).toEqual([])
    expect(toExpiredRunIds([run(1, 91 * DAY)], [], NOW, 'not a date')).toEqual([])
  })

  it('keeps a run whose storing date cannot be read', () => {
    expect(
      toExpiredRunIds([{ id: '1', runId: 'x', storedAt: 'not a date' }], [], NOW, SINCE),
    ).toEqual([])
  })
})

describe('keeperMark and publishedItemsByRun (#1698)', () => {
  const post = { collection: 'posts', id: '4', title: 'Library hours' }
  const event = { collection: 'events', id: '9', title: 'Park cleanup' }

  it('marks a run behind a published item a keeper, listing each item once', () => {
    const outcomes = [
      { runId: 'a', published: true, item: post },
      { runId: 'a', published: true, item: post },
      { runId: 'a', published: true, item: event },
    ]
    expect(keeperMark('a', outcomes)).toEqual({
      isKeeper: true,
      keptFor: 'posts 4: Library hours\nevents 9: Park cleanup',
    })
  })

  it('does not mark a run whose items are all unpublished, or that led to nothing', () => {
    const outcomes = [{ runId: 'a', published: false, item: post }]
    expect(keeperMark('a', outcomes)).toEqual({ isKeeper: false, keptFor: null })
    expect(keeperMark('b', outcomes)).toEqual({ isKeeper: false, keptFor: null })
  })

  it('agrees with what the cleanup keeps', () => {
    const outcomes = [
      { runId: 'a', published: true, item: post },
      { runId: 'b', published: false, item: event },
      { runId: 'c', published: true },
    ]
    const kept = runsBehindPublished(outcomes)
    for (const runId of ['a', 'b', 'c']) {
      expect(keeperMark(runId, outcomes).isKeeper).toBe(kept.has(runId))
    }
    expect([...publishedItemsByRun(outcomes).keys()]).toEqual(['a', 'c'])
  })
})

describe('stickyMark (#1698)', () => {
  it('stays a keeper once marked, and keeps every item it listed', () => {
    const stored = { isKeeper: true, keptFor: 'posts 4: Library hours' }
    expect(stickyMark(stored, { isKeeper: false, keptFor: null })).toEqual(stored)
    expect(stickyMark(stored, { isKeeper: true, keptFor: 'events 9: Park cleanup' })).toEqual({
      isKeeper: true,
      keptFor: 'posts 4: Library hours\nevents 9: Park cleanup',
    })
  })

  it('lists an item once, with its latest title', () => {
    const stored = { isKeeper: true, keptFor: 'posts 4: Old title' }
    expect(stickyMark(stored, { isKeeper: true, keptFor: 'posts 4: New title' }).keptFor).toBe(
      'posts 4: New title',
    )
  })

  it('stays unmarked while nothing was ever published', () => {
    const none = { isKeeper: false, keptFor: null }
    expect(stickyMark(none, none)).toEqual(none)
  })
})
