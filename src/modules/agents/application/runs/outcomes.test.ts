import { describe, expect, it, vi } from 'vitest'

import type { PublishedByRun, PublishedItem, PublishedItems } from '@/platform/lib'

import type { PublishedReads } from '../../domain/ports'
import type { StoredRun } from '../../domain/runRetention'
import { inMemoryRunLog } from '../../testing/inMemoryRunLog'
import { REPORT } from '../../testing/runLogContract'
import { outcomesOf } from './outcomes'

/*
 * What runs led to (#1698, #1874, #1931): what is published is read only through each area's
 * published reads, `fromRuns` and `among`, for events and then posts, whatever else the object it
 * is handed holds; the items reports point at come from the run log port. On the in-memory run log;
 * the same against real Payload: `cms/runRetention.payload.test.ts`, `cms/sourceRun.payload.test.ts`
 * and `cms/runReports.payload.test.ts`. An id that is no stored id stops the reading where the
 * reads are bound (`publishedOf`, `cms/tools/suggestionStores.test.ts`).
 */

const RUN_A: StoredRun = { id: '1', runId: 'run-a', storedAt: '2026-08-01T00:00:00.000Z' }
const RUN_B: StoredRun = { id: '2', runId: 'run-b', storedAt: '2026-08-02T00:00:00.000Z' }

/** A run log holding runs `1` and `2`, and reports pointing at these items. */
function runLogWith(targets: { run: string; kind: string | null; item: string | null }[] = []) {
  const log = inMemoryRunLog(
    [
      { ...RUN_A, agent: '10' },
      { ...RUN_B, agent: '10' },
    ],
    '10',
  )
  for (const [index, { run, kind, item }] of targets.entries()) {
    log.reports.push({
      ...REPORT,
      id: `r${index}`,
      run,
      targetCollection: kind as 'posts' | null,
      targetId: item,
    })
  }
  return log
}

/** A content type's published reads, answering these items. */
function publishedOf(byRun: PublishedByRun[] = [], live: PublishedItem[] = []) {
  return {
    fromRuns: vi.fn(async (_runIds: readonly string[]) => byRun),
    among: vi.fn(async (_ids: readonly string[]) => live),
  } satisfies PublishedItems
}

const readsOf = (events: PublishedItems, posts: PublishedItems): PublishedReads => ({
  events,
  posts,
})

describe('outcomesOf', () => {
  it('names the items published from each run, events first', async () => {
    const events = publishedOf([
      { id: '5', title: 'Skating', agentRunId: 'run-a', sourceRunId: null },
    ])
    const posts = publishedOf([
      { id: '7', title: 'Road work', agentRunId: 'someone-else', sourceRunId: 'run-a' },
      { id: '8', title: 'Leaf pickup', agentRunId: 'run-b', sourceRunId: 'run-b' },
    ])

    expect(await outcomesOf(runLogWith(), readsOf(events, posts), [RUN_A, RUN_B])).toEqual([
      {
        runId: 'run-a',
        published: true,
        item: { collection: 'events', id: '5', title: 'Skating' },
      },
      {
        runId: 'run-a',
        published: true,
        item: { collection: 'posts', id: '7', title: 'Road work' },
      },
      {
        runId: 'run-b',
        published: true,
        item: { collection: 'posts', id: '8', title: 'Leaf pickup' },
      },
      {
        runId: 'run-b',
        published: true,
        item: { collection: 'posts', id: '8', title: 'Leaf pickup' },
      },
    ])
    expect(events.fromRuns).toHaveBeenCalledWith(['run-a', 'run-b'])
    expect(posts.fromRuns).toHaveBeenCalledWith(['run-a', 'run-b'])
  })

  it('counts a run another item names only when it is one of the runs asked about', async () => {
    const posts = publishedOf([
      { id: '7', title: 'Road work', agentRunId: 'someone-else', sourceRunId: null },
    ])
    expect(await outcomesOf(runLogWith(), readsOf(publishedOf(), posts), [RUN_A])).toEqual([])
  })

  it('stops when a published read fails, rather than leave its items out', async () => {
    // Left out, the item would not keep its run, and the retention pass could delete the run
    const posts = publishedOf()
    posts.fromRuns.mockRejectedValueOnce(new Error('unreadable'))
    await expect(outcomesOf(runLogWith(), readsOf(publishedOf(), posts), [RUN_A])).rejects.toThrow(
      'unreadable',
    )
  })

  it('reads only events and posts, whatever else the object it is handed holds', async () => {
    const pages = publishedOf(
      [{ id: '3', title: 'About', agentRunId: 'run-a', sourceRunId: null }],
      [{ id: '3', title: 'About' }],
    )
    const wider = { ...readsOf(publishedOf(), publishedOf()), pages } as PublishedReads
    const log = runLogWith([{ run: '1', kind: 'pages', item: '3' }])

    expect(await outcomesOf(log, wider, [RUN_A])).toEqual([{ runId: 'run-a', published: false }])
    expect(pages.fromRuns).not.toHaveBeenCalled()
    expect(pages.among).not.toHaveBeenCalled()
  })

  it('asks each content type which of its reported items are published now', async () => {
    const events = publishedOf([], [{ id: '5', title: 'Skating' }])
    const posts = publishedOf([], [])
    const log = runLogWith([
      { run: '1', kind: 'events', item: '5' },
      { run: '2', kind: 'posts', item: '9' },
      { run: '2', kind: 'pages', item: '3' },
      { run: '99', kind: 'events', item: '6' },
      { run: '1', kind: 'events', item: null },
    ])

    expect(await outcomesOf(log, readsOf(events, posts), [RUN_A, RUN_B])).toEqual([
      {
        runId: 'run-a',
        published: true,
        item: { collection: 'events', id: '5', title: 'Skating' },
      },
      { runId: 'run-b', published: false },
      { runId: 'run-b', published: false },
    ])
    expect(events.among).toHaveBeenCalledExactlyOnceWith(['5'])
    expect(posts.among).toHaveBeenCalledExactlyOnceWith(['9'])
  })

  it('asks a content type nothing when no report points at it', async () => {
    const posts = publishedOf()
    const log = runLogWith([{ run: '1', kind: 'events', item: '5' }])
    await outcomesOf(log, readsOf(publishedOf(), posts), [RUN_A])
    expect(posts.among).not.toHaveBeenCalled()
  })

  it('reads nothing for no runs', async () => {
    const events = publishedOf()
    const log = runLogWith()
    const reportTargets = vi.spyOn(log, 'reportTargets')
    expect(await outcomesOf(log, readsOf(events, events), [])).toEqual([])
    expect(reportTargets).not.toHaveBeenCalled()
    expect(events.fromRuns).not.toHaveBeenCalled()
  })
})
