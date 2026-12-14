import type { PayloadRequest } from 'payload'
import { describe, expect, it, vi } from 'vitest'

import { contractOf } from '../../testing/publishedContracts'
import { PUBLISHED_TYPES, publishedOf, type SuggestionStores } from './suggestionStores'

/*
 * Least privilege for the run log (#1874): of each area's suggestion contract it gets the two
 * published reads it makes, `fromRuns` and `among`, never the intake or the review desk, which
 * store, publish and save. Where `cms.ts` binds it: `testing/composition.test.ts`.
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
