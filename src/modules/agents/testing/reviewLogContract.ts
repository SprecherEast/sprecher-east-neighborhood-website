import { beforeAll, describe, expect, it } from 'vitest'

import type { ItemId } from '@/platform/lib'

import type { NewReview, ReviewLog } from '../domain/ports'
import type { ReviewDecisions } from '../domain/publisherPorts'
import { REVIEWED } from '../domain/review.fixtures'
import { readReviewJudgment, type ReviewJudgment, type ReviewStatus } from '../domain/review'

/*
 * The review log's storage contract (#2043): one suite, run against every store of reviews, so the
 * in-memory fake the use cases' tests rely on behaves as the real store does on what the publisher
 * will rest on: a review reads back as recorded and pending; a new review of the same item
 * supersedes the pending one at its own time, and only that item's (the same id in the other
 * collection is another item); of two recorded at once exactly one stays pending; and an id the
 * store never gave names nothing. For the publisher (#1976): the pending reviews come the fewest
 * tries first, then the oldest; a review is settled once, only while pending; one about to be
 * published is first claimed, by one runner only, then settled or released; and only published or
 * claimed ones count toward the daily limit, and a claim older than a moment can be found again.
 * The live check's cases are in `liveCheckLogContract.ts`. No case names the store it runs on.
 * Runners: `testing/inMemoryReviewLog.test.ts` (the fake) and `data/reviews/reviewLog.payload.test.ts`
 * (Payload, on an in-memory database).
 */

/** A store under test, and what it needs from outside. */
export type ReviewLogFixture = {
  reviews: ReviewLog
  /** The publisher's side of the same store. */
  decisions: ReviewDecisions
  /** An agent account to review as, and a stored run to name as the filing run. */
  reviewer: ItemId
  filingRun: ItemId
  /** Two item ids, as the stores of events and posts give them. */
  items: [ItemId, ItemId]
  /** A review's status and when it was decided, read past access. */
  statusOf(id: ItemId): Promise<{ status: ReviewStatus; decidedAt: string | null }>
  /** The reasons a review was settled with, read past access. */
  reasonsOf(id: ItemId): Promise<string[]>
  /** Another stored run, whose reviews the report of `filingRun` never lists (#1977). */
  otherRun: ItemId
}

export const JUDGMENT = readReviewJudgment(REVIEWED) as ReviewJudgment

/**
 * New reviews of `fixture()`'s items, by its reviewer, filed on its run, the first a minute after
 * `start` and each later one a minute after the one before.
 */
export function reviewsFrom(start: string, fixture: () => ReviewLogFixture) {
  let at = Date.parse(start)
  return (item: ItemId, collection: 'posts' | 'events' = 'posts'): NewReview => {
    at += 60_000
    const { reviewer, filingRun } = fixture()
    return {
      collection,
      item,
      title: 'Holiday trash pickup moves a day',
      version: `${item}@${new Date(at).toISOString()}`,
      judgment: JUDGMENT,
      reviewer,
      filingRun,
      at: new Date(at).toISOString(),
    }
  }
}

/** Runs the contract against the store `setup` gives. */
export function describeReviewLogContract(name: string, setup: () => Promise<ReviewLogFixture>) {
  describe(`the review log: ${name}`, () => {
    let f: ReviewLogFixture
    const review = reviewsFrom('2026-12-14T10:00:00.000Z', () => f)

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

    it('supersedes only pending reviews: one claimed or held stays as the publisher left it', async () => {
      const claimed = await f.reviews.record(review(f.items[0]))
      const at = '2029-01-01T00:00:00.000Z'
      await f.decisions.claim(claimed, at)
      const held = await f.reviews.record(review(f.items[1]))
      await f.decisions.decide(held, { status: 'held', reasons: ['a reason'], at })
      await f.reviews.record(review(f.items[0]))
      await f.reviews.record(review(f.items[1]))
      expect(await f.statusOf(claimed)).toEqual({ status: 'publishing', decidedAt: at })
      expect(await f.statusOf(held)).toEqual({ status: 'held', decidedAt: at })
      expect(await f.reasonsOf(held)).toEqual(['a reason'])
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

    it('gives the publisher the pending reviews, the fewest tries first, then the oldest', async () => {
      const older = await f.reviews.record(review(f.items[0]))
      const newer = await f.reviews.record(review(f.items[1], 'events'))
      await f.decisions.retried(older)
      const ids = (await f.decisions.pending(100)).map((pending) => pending.id)
      expect(ids).toContain(newer)
      expect(ids.indexOf(newer)).toBeLessThan(ids.indexOf(older))
      expect(await f.decisions.pending(0)).toEqual([])
      const [first] = await f.decisions.pending(1)
      expect(first).toMatchObject({ judgment: JUDGMENT, reviewer: f.reviewer })
    })

    it('settles a review once, only while pending, and counts only the published ones', async () => {
      const kept = review(f.items[0])
      const published = await f.reviews.record(kept)
      const held = await f.reviews.record(review(f.items[1]))
      const at = '2030-01-01T00:00:00.000Z'
      expect(await f.decisions.decide(published, { status: 'published', reasons: [], at })).toBe(
        true,
      )
      expect(await f.decisions.decide(published, { status: 'held', reasons: ['x'], at })).toBe(
        false,
      )
      expect(await f.decisions.decide(held, { status: 'held', reasons: ['a reason'], at })).toBe(
        true,
      )
      expect(await f.decisions.decide('not-an-id', { status: 'held', reasons: [], at })).toBe(false)
      expect(await f.statusOf(published)).toEqual({ status: 'published', decidedAt: at })
      expect(await f.reviews.pendingOf(kept)).toBeNull()
      const ids = (await f.decisions.pending(100)).map((pending) => pending.id)
      expect(ids).not.toContain(published)
      expect(ids).not.toContain(held)
      expect(await f.decisions.publishedSince(at)).toBe(1)
      expect(await f.decisions.publishedSince('2030-01-01T00:00:00.001Z')).toBe(0)
    })

    it('claims a pending review once, so only one runner goes on to publish it', async () => {
      const id = await f.reviews.record(review(f.items[0]))
      const at = '2030-02-01T00:00:00.000Z'
      const claims = await Promise.all([f.decisions.claim(id, at), f.decisions.claim(id, at)])
      expect(claims.filter(Boolean)).toHaveLength(1)
      expect(await f.statusOf(id)).toEqual({ status: 'publishing', decidedAt: at })
      expect(await f.decisions.claim(id, at)).toBe(false)
      expect(await f.decisions.decide(id, { status: 'held', reasons: ['x'], at })).toBe(false)
      expect((await f.decisions.pending(100)).map((pending) => pending.id)).not.toContain(id)
      expect(await f.decisions.claim('not-an-id', at)).toBe(false)
    })

    it('settles only a claimed review, published or held with its reasons', async () => {
      const published = await f.reviews.record(review(f.items[0]))
      const held = await f.reviews.record(review(f.items[1], 'events'))
      const unclaimed = await f.reviews.record(review(f.items[1]))
      const at = '2030-03-01T00:00:00.000Z'
      await f.decisions.claim(published, at)
      await f.decisions.claim(held, at)
      const settle = f.decisions.settleClaim
      expect(await settle(published, { status: 'published', reasons: [], at })).toBe(true)
      expect(await settle(held, { status: 'held', reasons: ['a reason'], at })).toBe(true)
      expect(await settle(published, { status: 'held', reasons: ['x'], at })).toBe(false)
      expect(await settle(unclaimed, { status: 'published', reasons: [], at })).toBe(false)
      expect(await f.statusOf(published)).toEqual({ status: 'published', decidedAt: at })
      expect(await f.statusOf(held)).toEqual({ status: 'held', decidedAt: at })
      expect(await f.reasonsOf(held)).toEqual(['a reason'])
      expect(await f.statusOf(unclaimed)).toEqual({ status: 'pending', decidedAt: null })
    })

    it('releases a claim back to pending, and nothing else', async () => {
      const claimed = await f.reviews.record(review(f.items[0], 'events'))
      const held = await f.reviews.record(review(f.items[1]))
      const at = '2030-04-01T00:00:00.000Z'
      await f.decisions.claim(claimed, at)
      await f.decisions.decide(held, { status: 'held', reasons: [], at })
      await f.decisions.release(claimed)
      await f.decisions.release(held)
      expect(await f.statusOf(claimed)).toEqual({ status: 'pending', decidedAt: null })
      expect(await f.statusOf(held)).toEqual({ status: 'held', decidedAt: at })
    })

    it('gives the claims made before a moment, and no other review', async () => {
      const stuck = await f.reviews.record(review(f.items[0]))
      const fresh = await f.reviews.record(review(f.items[1]))
      const pending = await f.reviews.record(review(f.items[0], 'events'))
      await f.decisions.claim(stuck, '2028-01-01T00:00:00.000Z')
      await f.decisions.claim(fresh, '2028-01-01T01:00:00.000Z')
      const ids = (await f.decisions.claimedBefore('2028-01-01T00:30:00.000Z')).map((r) => r.id)
      expect(ids).toContain(stuck)
      expect(ids).not.toContain(fresh)
      expect(ids).not.toContain(pending)
      const [first] = await f.decisions.claimedBefore('2028-01-01T00:30:00.000Z')
      expect(first).toMatchObject({ judgment: JUDGMENT, reviewer: f.reviewer })
    })

    it('counts a claimed review toward the daily limit, as if it were published', async () => {
      const id = await f.reviews.record(review(f.items[0]))
      const at = '2031-01-01T00:00:00.000Z'
      await f.decisions.claim(id, at)
      expect(await f.decisions.publishedSince(at)).toBe(1)
    })
  })
}
