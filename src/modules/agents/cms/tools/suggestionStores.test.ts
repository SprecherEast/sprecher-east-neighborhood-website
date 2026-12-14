import type { PayloadRequest } from 'payload'
import { describe, expect, it, vi } from 'vitest'

import { PUBLISHED_TYPES } from '../../domain/runRetention'
import { contractOf } from '../../testing/publishedContracts'
import {
  type PublishedReach,
  publishedOf,
  publishedReadsFor,
  type SuggestionStores,
} from './suggestionStores'

/*
 * Least privilege for the run log (#1874): of each area's suggestion contract it gets the two
 * published reads it makes, `fromRuns` and `among`, never the intake or the review desk, which
 * store, publish and save. Where `cms.ts` binds it: `testing/composition.test.ts`. And it fails
 * closed: an answer naming an id that is no stored id stops the reading rather than drop the item
 * (#1874), so the retention pass deletes nothing that hour.
 */

const req = {} as PayloadRequest

describe('publishedOf', () => {
  it('gives the run log each type’s fromRuns and among, and nothing else of its contract', async () => {
    const reached = vi.fn()
    const posts = contractOf(reached)
    const events = contractOf(reached)
    const stores = {
      posts: () => posts,
      events: () => events,
    } as unknown as SuggestionStores

    const reach = publishedOf(stores)
    expect(Object.keys(reach)).toEqual([...PUBLISHED_TYPES])
    for (const [collection, own] of [
      ['events', events],
      ['posts', posts],
    ] as const) {
      const part = reach[collection](req)
      expect(Object.keys(part).sort()).toEqual(['among', 'fromRuns'])
      await part.fromRuns(['run-a'])
      await part.among(['5'])
      expect(own.published.fromRuns).toHaveBeenCalledExactlyOnceWith(['run-a'])
      expect(own.published.among).toHaveBeenCalledExactlyOnceWith(['5'])
    }
    expect(reached).not.toHaveBeenCalled()
  })
})

describe('the published reads publishedOf gives', () => {
  /** Contracts whose published reads answer these items, for posts and for events alike. */
  const answering = (byRun: object[], live: object[]) => {
    const reached = vi.fn()
    const contract = contractOf(reached)
    contract.published.fromRuns.mockResolvedValue(byRun as never)
    contract.published.among.mockResolvedValue(live as never)
    return publishedOf({
      posts: () => contract,
      events: () => contract,
    } as unknown as SuggestionStores)
  }

  it('pass on answers whose ids are stored ids, unchanged', async () => {
    const byRun = [{ id: '7', title: 'Road work', agentRunId: 'run-a', sourceRunId: null }]
    const reach = answering(byRun, [{ id: '5', title: 'Skating' }])
    expect(await reach.posts(req).fromRuns(['run-a'])).toEqual(byRun)
    expect(await reach.events(req).among(['5'])).toEqual([{ id: '5', title: 'Skating' }])
  })

  it('stop when an item naming a run has an id that is no stored id, rather than leave it out', async () => {
    const reach = answering(
      [{ id: 'x7', title: 'Odd', agentRunId: 'run-a', sourceRunId: null }],
      [],
    )
    await expect(reach.posts(req).fromRuns(['run-a'])).rejects.toThrow(
      'The published posts read answered an id that is no stored id.',
    )
  })

  it('stop when a reported item is answered as published with an id that is no stored id', async () => {
    const reach = answering([], [{ id: '05', title: 'Skating' }])
    await expect(reach.events(req).among(['5'])).rejects.toThrow(
      'The published events read answered an id that is no stored id.',
    )
  })
})

describe('publishedReadsFor', () => {
  it('binds each published type’s reads to the one request, and only those types', () => {
    const asked: [string, PayloadRequest][] = []
    const readsFor = (type: string) => (on: PayloadRequest) => {
      asked.push([type, on])
      return { fromRuns: vi.fn(), among: vi.fn() }
    }
    const reach = { events: readsFor('events'), posts: readsFor('posts') }
    const wider = { ...reach, pages: readsFor('pages') } as PublishedReach

    const reads = publishedReadsFor(wider, req)
    expect(Object.keys(reads)).toEqual([...PUBLISHED_TYPES])
    expect(asked).toEqual([
      ['events', req],
      ['posts', req],
    ])
  })
})
