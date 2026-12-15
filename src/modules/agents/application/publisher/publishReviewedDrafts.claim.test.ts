import { describe, expect, it } from 'vitest'

import type { ItemId } from '@/platform/lib'

import { PUBLISHER_HOLD, PUBLISHER_LIMITS, publishedDecision } from '../../domain/autoPublish'
import {
  type PublisherHarness,
  postNumber,
  publishedEarlier,
  publisherHarness,
} from '../../testing/publisherHarness'

/*
 * The publisher's claim on a review (#1976): a review is claimed in one conditional write before
 * its item is published, so of two runners only one publishes it; a publish that throws gives the
 * claim back, and one that went through counts toward the day's share whatever settling it does.
 */

describe('the claim before publishing', () => {
  it('claims the review, then settles it as published', async () => {
    const h = publisherHarness()
    const id = await h.ready()
    const claimed: string[] = []
    const { claim } = h.stores.reviews
    h.stores.reviews = {
      ...h.stores.reviews,
      claim: async (review, at) => {
        claimed.push(review)
        return claim(review, at)
      },
    }
    await h.pass()
    expect(claimed).toEqual([h.reviewOf(id)?.id])
    expect(h.reviewOf(id)?.status).toBe('published')
  })

  it('publishes nothing when another runner claimed the review first', async () => {
    const h = publisherHarness()
    const id = await h.ready()
    h.stores.reviews = { ...h.stores.reviews, claim: async () => false }
    const pass = await h.pass()
    expect(pass.published).toEqual([])
    expect((await h.read(id))?.state.liveStatus).toBe('draft')
  })

  it('gives the claim back, pending and tried once more, when the publish throws', async () => {
    const h = publisherHarness()
    const id = await h.ready()
    h.stores.desks.posts = {
      ...h.posts.desk,
      publish: async () => {
        throw new Error('down')
      },
    }
    expect((await h.pass()).waiting).toEqual([h.reviewOf(id)?.id])
    expect(h.reviewOf(id)).toMatchObject({ status: 'pending', attempts: 1, decidedAt: null })
  })

  it('keeps the claim, and reports it, when what went live can’t be confirmed', async () => {
    const h = publisherHarness()
    const id = await h.ready()
    const { release } = h.stores.reviews
    const released: string[] = []
    h.stores.reviews = {
      ...h.stores.reviews,
      release: async (review) => {
        released.push(review)
        return release(review)
      },
    }
    h.stores.desks.posts = { ...h.posts.desk, publish: async () => ({ status: 'liveUnreviewed' }) }
    const pass = await h.pass()
    expect(pass).toMatchObject({ liveUnreviewed: [h.reviewOf(id)?.id], published: [], waiting: [] })
    expect(released).toEqual([])
    expect(h.reviewOf(id)).toMatchObject({ status: 'publishing', attempts: 0 })
  })

  it('counts a publish toward the day’s share even when settling its review fails', async () => {
    const h = publisherHarness()
    const first = await h.ready(postNumber(1))
    const second = await h.ready(postNumber(2))
    publishedEarlier(h, PUBLISHER_LIMITS.publishedPerDay - 1, '2026-12-14T01:00:00.000Z')
    h.stores.reviews = {
      ...h.stores.reviews,
      settleClaim: async () => {
        throw new Error('down')
      },
    }
    const pass = await h.pass()
    expect(pass).toMatchObject({ published: [h.reviewOf(first)?.id], stopped: 'daily-limit' })
    expect((await h.read(first))?.state.liveStatus).toBe('published')
    expect(h.reviewOf(second)?.status).toBe('pending')
    expect((await h.read(second))?.state.liveStatus).toBe('draft')
  })
})

describe('a claim a stopped pass left behind', () => {
  /** Half an hour and a minute before the harness's pass, past the time a claim may take. */
  const STUCK_AT = '2026-12-14T12:29:00.000Z'

  /** A ready item whose review was claimed at `at` and never settled, published first if asked. */
  async function claimedAt(h: PublisherHarness, at = STUCK_AT, { published = false } = {}) {
    const id = await h.ready()
    const review = h.reviewOf(id)
    if (!review) throw new Error('no review')
    await h.reviews.claim(review.id, at)
    if (published) {
      const decision = publishedDecision(review, new Date(at))
      await h.posts.desk.publish(id, { decision, approve: true, version: review.version })
    }
    return { id, review: review.id as ItemId }
  }

  it('settles as published a claim whose item went live with its line', async () => {
    const h = publisherHarness()
    const { review } = await claimedAt(h, STUCK_AT, { published: true })
    const pass = await h.pass()
    expect(pass.recovered).toEqual([review])
    expect(h.reviews.reviews.find((r) => r.id === review)?.status).toBe('published')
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
    expect(h.reviewOf(id)).toMatchObject({ status: 'held', reasons: [PUBLISHER_HOLD.stale] })
    expect((await h.read(id))?.state.liveStatus).toBe('draft')
  })

  it('leaves a claim younger than half an hour alone', async () => {
    const h = publisherHarness()
    const { id } = await claimedAt(h, '2026-12-14T12:45:00.000Z')
    const pass = await h.pass()
    expect(pass.recovered).toEqual([])
    expect(h.reviewOf(id)?.status).toBe('publishing')
  })
})
