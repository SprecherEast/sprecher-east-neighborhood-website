import { beforeAll, describe, expect, it } from 'vitest'

import type { ItemId } from '@/platform/lib'

import type { NewReview } from '../domain/ports'
import { JUDGMENT, type ReviewLogFixture } from './reviewLogContract'

/*
 * The review log's storage contract for the live check (#1977), run against every store of reviews
 * beside the review log's own (`reviewLogContract.ts`), on the same fixture: a published review is
 * due its live check once it was published before a moment, the fewest tries first, until its
 * check is recorded, once, with its reasons; and a run's report reads the published and held
 * reviews of the items that run filed, and no other. No case names the store it runs on.
 */

/** Runs the live check's contract against the store `setup` gives. */
export function describeLiveCheckContract(name: string, setup: () => Promise<ReviewLogFixture>) {
  describe(`the review log’s live checks: ${name}`, () => {
    let f: ReviewLogFixture
    let at = Date.parse('2027-05-01T00:00:00.000Z')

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

    /** A review of `item`, recorded and settled as published at `at`; its id. */
    async function publishedAt(item: ItemId, at: string, filingRun = f.filingRun) {
      const id = await f.reviews.record({ ...review(item), filingRun })
      await f.decisions.decide(id, { status: 'published', reasons: [], at })
      return id
    }

    it('gives the published reviews due their live check, the fewest tries first, until it is recorded', async () => {
      const older = await publishedAt(f.items[0], '2027-06-01T00:00:00.000Z')
      const newer = await publishedAt(f.items[1], '2027-06-01T00:05:00.000Z')
      const tooNew = await publishedAt(f.items[0], '2027-06-01T00:20:00.000Z')
      const pending = await f.reviews.record(review(f.items[1]))
      const due = async () =>
        (await f.decisions.dueForLiveCheck('2027-06-01T00:10:00.000Z', 100)).map((r) => r.id)
      expect(await due()).toEqual(expect.arrayContaining([older, newer]))
      expect(await due()).not.toContain(tooNew)
      expect(await due()).not.toContain(pending)
      expect((await due()).indexOf(older)).toBeLessThan((await due()).indexOf(newer))

      await f.decisions.liveCheckRetried(older)
      expect((await due()).indexOf(newer)).toBeLessThan((await due()).indexOf(older))
      const [first] = (await f.decisions.dueForLiveCheck('2027-06-01T00:10:00.000Z', 100)).filter(
        (r) => r.id === older,
      )
      expect(first).toMatchObject({ judgment: JUDGMENT, reviewer: f.reviewer, liveCheckTries: 1 })
      expect(await f.decisions.dueForLiveCheck('2027-06-01T00:10:00.000Z', 0)).toEqual([])

      const at = '2027-06-01T00:30:00.000Z'
      expect(await f.decisions.settleLiveCheck(older, { outcome: 'lands', reasons: [], at })).toBe(
        true,
      )
      expect(
        await f.decisions.settleLiveCheck(older, { outcome: 'taken-back', reasons: ['x'], at }),
      ).toBe(false)
      expect(
        await f.decisions.settleLiveCheck(pending, { outcome: 'lands', reasons: [], at }),
      ).toBe(false)
      expect(await due()).not.toContain(older)
      expect(await f.statusOf(older)).toEqual({
        status: 'published',
        decidedAt: '2027-06-01T00:00:00.000Z',
      })
    })

    it('records a take-back after the live check with its reasons, and the run’s report reads it', async () => {
      const run = f.otherRun
      const back = await publishedAt(f.items[0], '2027-07-01T00:00:00.000Z', run)
      const live = await publishedAt(f.items[1], '2027-07-01T00:01:00.000Z', run)
      const held = await f.reviews.record({ ...review(f.items[0], 'events'), filingRun: run })
      await f.decisions.decide(held, {
        status: 'held',
        reasons: ['a reason'],
        at: '2027-07-01T00:02:00.000Z',
      })
      await f.reviews.record({ ...review(f.items[1], 'events'), filingRun: run })
      await publishedAt(f.items[0], '2027-07-01T00:03:00.000Z')
      const at = '2027-07-01T00:30:00.000Z'
      expect(
        await f.decisions.settleLiveCheck(back, { outcome: 'taken-back', reasons: ['broken'], at }),
      ).toBe(true)
      expect(await f.reasonsOf(back)).toEqual(['broken'])

      const settled = await f.decisions.settledOfRun(run)
      expect(settled.map((r) => r.id).sort()).toEqual([back, live, held].sort())
      expect(settled.find((r) => r.id === back)).toEqual({
        id: back,
        collection: 'posts',
        item: f.items[0],
        title: 'Holiday trash pickup moves a day',
        status: 'published',
        reasons: ['broken'],
        decidedAt: '2027-07-01T00:00:00.000Z',
        liveCheck: 'taken-back',
        liveCheckedAt: at,
      })
      expect(settled.find((r) => r.id === held)).toMatchObject({
        status: 'held',
        reasons: ['a reason'],
        liveCheck: null,
      })
      expect(await f.decisions.settledOfRun('not-an-id')).toEqual([])
    })
  })
}
