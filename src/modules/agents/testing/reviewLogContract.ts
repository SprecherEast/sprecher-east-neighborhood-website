import { beforeAll, describe, expect, it } from 'vitest'

import type { ItemId } from '@/platform/lib'

import type { NewReview, ReviewLog } from '../domain/ports'
import { REVIEWED } from '../domain/review.fixtures'
import { readReviewJudgment, type ReviewJudgment, type ReviewStatus } from '../domain/review'

/*
 * The review log's storage contract (#2043): one suite, run against every store of reviews, so the
 * in-memory fake the use cases' tests rely on behaves as the real store does on what the publisher
 * will rest on: a review reads back as recorded and pending; a new review of the same item
 * supersedes the pending one at its own time, and only that item's (the same id in the other
 * collection is another item); of two recorded at once exactly one stays pending; and an id the
 * store never gave names nothing. No case names the store it runs on.
 * Runners: `testing/inMemoryReviewLog.test.ts` (the fake) and `data/reviews/reviewLog.payload.test.ts`
 * (Payload, on an in-memory database).
 */

/** A store under test, and what it needs from outside. */
export type ReviewLogFixture = {
  reviews: ReviewLog
  /** An agent account to review as, and a stored run to name as the filing run. */
  reviewer: ItemId
  filingRun: ItemId
  /** Two item ids, as the stores of events and posts give them. */
  items: [ItemId, ItemId]
  /** A review's status and when it was decided, read past access. */
  statusOf(id: ItemId): Promise<{ status: ReviewStatus; decidedAt: string | null }>
}

const JUDGMENT = readReviewJudgment(REVIEWED) as ReviewJudgment

/** Runs the contract against the store `setup` gives. */
export function describeReviewLogContract(name: string, setup: () => Promise<ReviewLogFixture>) {
  describe(`the review log: ${name}`, () => {
    let f: ReviewLogFixture
    let at = Date.parse('2026-12-14T10:00:00.000Z')

    /** A review of `item` in `collection`, each recorded a minute after the one before. */
    const review = (item: ItemId, collection: 'posts' | 'events' = 'posts'): NewReview => {
      at += 60_000
      return {
        collection,
        item,
        title: 'Holiday trash pickup moves a day',
        version: `${item}@${new Date(at).toISOString()}`,
        judgment: JUDGMENT,
        reviewer: f.reviewer,
        filingRun: f.filingRun,
        at: new Date(at).toISOString(),
      }
    }

    beforeAll(async () => {
      f = await setup()
    }, 60_000)

    it('reads a review back as recorded, pending', async () => {
      const recorded = review(f.items[0])
      const id = await f.reviews.record(recorded)
      expect(await f.reviews.pendingOf(recorded)).toEqual({ ...recorded, id, status: 'pending' })
      expect(await f.statusOf(id)).toEqual({ status: 'pending', decidedAt: null })
    })

    it('keeps a review whose filing run is no longer stored', async () => {
      const recorded = { ...review(f.items[1], 'events'), filingRun: null }
      await f.reviews.record(recorded)
      expect(await f.reviews.pendingOf(recorded)).toMatchObject({ filingRun: null })
    })

    it('supersedes the item’s pending review at the new one’s time, and only that item’s', async () => {
      const [first, other, sameIdElsewhere] = [
        review(f.items[1]),
        review(f.items[0], 'events'),
        review(f.items[1], 'events'),
      ]
      const firstId = await f.reviews.record(first)
      const otherId = await f.reviews.record(other)
      const elsewhereId = await f.reviews.record(sameIdElsewhere)
      const second = review(f.items[1])
      const secondId = await f.reviews.record(second)
      expect(await f.statusOf(firstId)).toEqual({ status: 'superseded', decidedAt: second.at })
      expect(await f.reviews.pendingOf(second)).toMatchObject({ id: secondId })
      expect(await f.statusOf(otherId)).toEqual({ status: 'pending', decidedAt: null })
      expect(await f.statusOf(elsewhereId)).toEqual({ status: 'pending', decidedAt: null })
    })

    it('leaves exactly one review pending when two are recorded at once', async () => {
      const ids = await Promise.all([
        f.reviews.record(review(f.items[0])),
        f.reviews.record(review(f.items[0])),
      ])
      const statuses = await Promise.all(ids.map((id) => f.statusOf(id)))
      expect(statuses.filter(({ status }) => status === 'pending')).toHaveLength(1)
      const pending = await f.reviews.pendingOf({ collection: 'posts', item: f.items[0] })
      expect(ids).toContain(pending?.id)
    })

    it('finds nothing pending for an item it holds no review of, or an id it never gave', async () => {
      expect(await f.reviews.pendingOf({ collection: 'events', item: '987654' })).toBeNull()
      expect(await f.reviews.pendingOf({ collection: 'posts', item: 'not-an-id' })).toBeNull()
    })
  })
}
