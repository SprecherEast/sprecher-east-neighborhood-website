import { describe, expect, it } from 'vitest'

import { reviewHarness, REVIEWER, SCOUT } from '../../testing/reviewHarness'
import { reviewFlows } from './reviewFlows'

/*
 * The reviewer's flows as `cms.ts` binds them (#2044): only a caller holding `review` reads the
 * queue or records a review, whatever reaches them, so a tool bound to them can't serve anyone else.
 */

const flowsOn = (h: ReturnType<typeof reviewHarness>) =>
  reviewFlows(
    { desks: { posts: h.posts.desk, events: h.events.desk }, runLog: h.runLog, reviews: h.reviews },
    () => new Date('2026-12-14T12:00:00.000Z'),
  )

describe('the reviewer’s flows', () => {
  it('read and record for a caller holding review', async () => {
    const h = reviewHarness()
    const id = await h.file()
    const flows = flowsOn(h)
    expect((await flows.findReviewQueue(REVIEWER, 10)).map((packet) => packet.id)).toEqual([id])
    expect(await flows.recordReview(REVIEWER, await h.inputFor(id))).toMatchObject({
      status: 'recorded',
    })
  })

  it('read nothing and record nothing for a caller without it', async () => {
    const h = reviewHarness()
    const id = await h.file()
    const flows = flowsOn(h)
    const reader = { ...REVIEWER, scopes: ['read' as const] }
    for (const caller of [reader, SCOUT, null]) {
      expect(await flows.findReviewQueue(caller, 10)).toEqual([])
      expect(await flows.recordReview(caller, await h.inputFor(id))).toEqual({
        refused: 'not-found',
      })
    }
    expect(await h.reviews.pendingOf({ collection: 'posts', item: id })).toBeNull()
  })
})
