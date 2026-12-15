import { describe, expect, it } from 'vitest'

import { type ItemId, TAKEN_BACK_UNREVIEWED } from '@/platform/lib'

import { PUBLISHER_HOLD, publishedDecision } from '../../domain/autoPublish'
import { type PublisherHarness, publisherHarness } from '../../testing/publisherHarness'

/*
 * The claims a stopped pass left behind (#1976): settled at the start of a pass once over half an
 * hour old. An item live with the review's line is asked which version went live
 * (`desk.confirmLive`): the reviewed one settles it published; another one is taken back, or left
 * when someone published it, and held as stale; when that can't be told or taken back, the claim
 * stays, reported, for the next pass.
 */

/** Half an hour and a minute before the harness's pass, past the time a claim may take. */
const STUCK_AT = '2026-12-14T12:29:00.000Z'

/**
 * A ready item whose review was claimed at `at` and never settled; `before` runs between the claim
 * and the publish, which happens only when `published`, as the publisher's own (its line, approved).
 */
async function claimedAt(
  h: PublisherHarness,
  at = STUCK_AT,
  { published = false, before = async (_id: ItemId) => {} } = {},
) {
  const id = await h.ready()
  const review = h.reviewOf(id)
  if (!review) throw new Error('no review')
  await h.reviews.claim(review.id, at)
  await before(id)
  if (published) {
    const decision = publishedDecision(review, new Date(at))
    await h.posts.desk.publish(id, { decision, approve: true })
  }
  return { id, review: review.id as ItemId }
}

const reviewIn = (h: PublisherHarness, review: ItemId) =>
  h.reviews.reviews.find((r) => r.id === review)

describe('a claim a stopped pass left behind', () => {
  it('settles as published a claim whose item went live from the version reviewed', async () => {
    const h = publisherHarness()
    const { id, review } = await claimedAt(h, STUCK_AT, { published: true })
    const pass = await h.pass()
    expect(pass.recovered).toEqual([review])
    expect(reviewIn(h, review)?.status).toBe('published')
    expect((await h.read(id))?.state.liveStatus).toBe('published')
  })

  it('takes back and holds as stale a claim whose item went live from another version', async () => {
    const h = publisherHarness()
    const saved = async (id: ItemId) => {
      await h.posts.desk.saveDraft(
        id,
        { summary: 'Saved.' },
        { decision: 'Saved.', versionOnly: false },
      )
    }
    const { id, review } = await claimedAt(h, STUCK_AT, { published: true, before: saved })
    const pass = await h.pass()
    expect(pass.recovered).toEqual([review])
    expect(reviewIn(h, review)).toMatchObject({ status: 'held', reasons: [PUBLISHER_HOLD.stale] })
    const item = await h.read(id)
    expect(item?.state).toMatchObject({ liveStatus: 'draft', moderationStatus: 'suggested' })
    expect(item?.state.publishDecision?.split('\n')).toContain(TAKEN_BACK_UNREVIEWED)
  })

  it('holds as stale, and leaves live, a claim whose item someone published just before', async () => {
    const h = publisherHarness()
    const staff = async (id: ItemId) => {
      await h.posts.desk.publish(id, { decision: 'Published by staff.', approve: true })
    }
    const { id, review } = await claimedAt(h, STUCK_AT, { published: true, before: staff })
    const pass = await h.pass()
    expect(pass.recovered).toEqual([review])
    expect(reviewIn(h, review)).toMatchObject({ status: 'held', reasons: [PUBLISHER_HOLD.stale] })
    const item = await h.read(id)
    expect(item?.state.liveStatus).toBe('published')
    expect(item?.state.publishDecision?.split('\n')).not.toContain(TAKEN_BACK_UNREVIEWED)
  })

  it('keeps, and reports, a claim whose item is live when the desk can’t confirm it', async () => {
    const h = publisherHarness()
    const { id, review } = await claimedAt(h, STUCK_AT, { published: true })
    h.stores.desks.posts = {
      ...h.posts.desk,
      confirmLive: async () => ({ status: 'liveUnreviewed' }),
    }
    const pass = await h.pass()
    expect(pass).toMatchObject({ recovered: [], liveUnreviewed: [review] })
    expect(reviewIn(h, review)?.status).toBe('publishing')
    expect((await h.read(id))?.state.liveStatus).toBe('published')
  })

  it('leaves as it is a claim whose item can’t be read', async () => {
    const h = publisherHarness()
    const { review } = await claimedAt(h, STUCK_AT, { published: true })
    h.stores.desks.posts = {
      ...h.posts.desk,
      read: async () => {
        throw new Error('down')
      },
    }
    const pass = await h.pass()
    expect(pass).toMatchObject({ recovered: [], liveUnreviewed: [] })
    expect(reviewIn(h, review)?.status).toBe('publishing')
  })

  it('gives back a claim whose item is still the version reviewed, and the pass goes on with it', async () => {
    const h = publisherHarness()
    const { id, review } = await claimedAt(h)
    const pass = await h.pass()
    expect(pass).toMatchObject({ recovered: [review], published: [review] })
    expect((await h.read(id))?.state.liveStatus).toBe('published')
  })

  it('holds as stale a claim whose item changed since', async () => {
    const h = publisherHarness()
    const { id, review } = await claimedAt(h)
    await h.posts.desk.saveDraft(
      id,
      { summary: 'Edited.' },
      { decision: 'Saved.', versionOnly: false },
    )
    const pass = await h.pass()
    expect(pass.recovered).toEqual([review])
    expect(reviewIn(h, review)).toMatchObject({ status: 'held', reasons: [PUBLISHER_HOLD.stale] })
    expect((await h.read(id))?.state.liveStatus).toBe('draft')
  })

  it('leaves a claim younger than half an hour alone', async () => {
    const h = publisherHarness()
    const { review } = await claimedAt(h, '2026-12-14T12:45:00.000Z')
    const pass = await h.pass()
    expect(pass.recovered).toEqual([])
    expect(reviewIn(h, review)?.status).toBe('publishing')
  })
})
