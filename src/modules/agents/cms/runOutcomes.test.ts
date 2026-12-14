import type { PayloadRequest } from 'payload'
import { describe, expect, it, vi } from 'vitest'

import type { PublishedByRun, PublishedItem, PublishedItems } from '@/platform/lib'

import type { StoredRun } from '../domain/runRetention'
import { AGENT_REVIEW_ITEMS } from './agentRuns'
import { outcomesOf } from './runOutcomes'
import type { PublishedReach } from './tools/suggestionStores'

/*
 * What the run log reads of events and posts (#1874): only what each area's suggestion contract
 * says is published, through its `fromRuns` and `among`, never a query on either table. The run
 * log's own reads (its review items) stay Payload's. The whole rule against real Payload, keeper
 * marks and deletions included: `runRetention.payload.test.ts`, `sourceRun.payload.test.ts` and
 * `runReports.payload.test.ts`.
 */

const RUN_A: StoredRun = { id: 1, runId: 'run-a', storedAt: '2026-08-01T00:00:00.000Z' }
const RUN_B: StoredRun = { id: 2, runId: 'run-b', storedAt: '2026-08-02T00:00:00.000Z' }

/** A request whose Payload holds these review items, and refuses a query on anything else. */
function requestWith(reviewItems: object[] = []) {
  const find = vi.fn(async ({ collection }: { collection: string }) => {
    if (collection !== AGENT_REVIEW_ITEMS) throw new Error(`The run log queried ${collection}.`)
    return { docs: reviewItems }
  })
  return { req: { payload: { find } } as unknown as PayloadRequest, find }
}

/** A content type's published reads, answering these items. */
function publishedOf(byRun: PublishedByRun[] = [], live: PublishedItem[] = []) {
  return {
    fromRuns: vi.fn(async (_runIds: readonly string[]) => byRun),
    among: vi.fn(async (_ids: readonly string[]) => live),
  } satisfies PublishedItems
}

const reachOf = (events: PublishedItems, posts: PublishedItems): PublishedReach => ({
  events: () => events,
  posts: () => posts,
})

describe('what the run log reads of published items', () => {
  it('names the items published from each run, events first, with their stored ids', async () => {
    const events = publishedOf([
      { id: '5', title: 'Skating', agentRunId: 'run-a', sourceRunId: null },
    ])
    const posts = publishedOf([
      { id: '7', title: 'Road work', agentRunId: 'someone-else', sourceRunId: 'run-a' },
      { id: '8', title: 'Leaf pickup', agentRunId: 'run-b', sourceRunId: 'run-b' },
    ])
    const { req } = requestWith()

    expect(await outcomesOf(req, reachOf(events, posts), [RUN_A, RUN_B])).toEqual([
      { runId: 'run-a', published: true, item: { collection: 'events', id: 5, title: 'Skating' } },
      { runId: 'run-a', published: true, item: { collection: 'posts', id: 7, title: 'Road work' } },
      {
        runId: 'run-b',
        published: true,
        item: { collection: 'posts', id: 8, title: 'Leaf pickup' },
      },
      {
        runId: 'run-b',
        published: true,
        item: { collection: 'posts', id: 8, title: 'Leaf pickup' },
      },
    ])
    expect(events.fromRuns).toHaveBeenCalledWith(['run-a', 'run-b'])
    expect(posts.fromRuns).toHaveBeenCalledWith(['run-a', 'run-b'])
  })

  it('counts a run another item names only when it is one of the runs asked about', async () => {
    const posts = publishedOf([
      { id: '7', title: 'Road work', agentRunId: 'someone-else', sourceRunId: null },
    ])
    const { req } = requestWith()
    expect(await outcomesOf(req, reachOf(publishedOf(), posts), [RUN_A])).toEqual([])
  })

  it('stops when a published item’s id is no stored id, rather than leave it out', async () => {
    // Left out, the item would not keep its run, and the retention pass could delete the run
    const posts = publishedOf([{ id: 'x7', title: 'Odd', agentRunId: 'run-a', sourceRunId: null }])
    const { req } = requestWith()
    await expect(outcomesOf(req, reachOf(publishedOf(), posts), [RUN_A])).rejects.toThrow(
      'The published posts read answered an id that is no stored id.',
    )
  })

  it('stops when a reported item is answered as published with an id that is no stored id', async () => {
    const events = publishedOf([], [{ id: '05', title: 'Skating' }])
    const { req } = requestWith([{ run: 1, targetCollection: 'events', targetId: 5 }])
    await expect(outcomesOf(req, reachOf(events, publishedOf()), [RUN_A])).rejects.toThrow(
      'The published events read answered an id that is no stored id.',
    )
  })

  it('reads only events and posts, whatever else the object it is handed holds', async () => {
    const pages = publishedOf(
      [{ id: '3', title: 'About', agentRunId: 'run-a', sourceRunId: null }],
      [{ id: '3', title: 'About' }],
    )
    const wider = { ...reachOf(publishedOf(), publishedOf()), pages: () => pages }
    const { req } = requestWith([{ run: 1, targetCollection: 'pages', targetId: 3 }])

    expect(await outcomesOf(req, wider, [RUN_A])).toEqual([{ runId: 'run-a', published: false }])
    expect(pages.fromRuns).not.toHaveBeenCalled()
    expect(pages.among).not.toHaveBeenCalled()
  })

  it('asks each content type which of its reported items are published now', async () => {
    const events = publishedOf([], [{ id: '5', title: 'Skating' }])
    const posts = publishedOf([], [])
    const { req, find } = requestWith([
      { run: 1, targetCollection: 'events', targetId: 5 },
      { run: { id: 2 }, targetCollection: 'posts', targetId: 9 },
      { run: 2, targetCollection: 'pages', targetId: 3 },
      { run: 99, targetCollection: 'events', targetId: 6 },
    ])

    expect(await outcomesOf(req, reachOf(events, posts), [RUN_A, RUN_B])).toEqual([
      { runId: 'run-a', published: true, item: { collection: 'events', id: 5, title: 'Skating' } },
      { runId: 'run-b', published: false },
      { runId: 'run-b', published: false },
    ])
    expect(events.among).toHaveBeenCalledExactlyOnceWith(['5'])
    expect(posts.among).toHaveBeenCalledExactlyOnceWith(['9'])
    // Its own review items are the only table it queries
    expect(find.mock.calls.map(([query]) => query.collection)).toEqual([AGENT_REVIEW_ITEMS])
  })

  it('asks a content type nothing when no report points at it', async () => {
    const events = publishedOf()
    const posts = publishedOf()
    const { req } = requestWith([{ run: 1, targetCollection: 'events', targetId: 5 }])
    await outcomesOf(req, reachOf(events, posts), [RUN_A])
    expect(posts.among).not.toHaveBeenCalled()
  })

  it('reads nothing for no runs', async () => {
    const events = publishedOf()
    const { req, find } = requestWith()
    expect(await outcomesOf(req, reachOf(events, events), [])).toEqual([])
    expect(find).not.toHaveBeenCalled()
    expect(events.fromRuns).not.toHaveBeenCalled()
  })
})
