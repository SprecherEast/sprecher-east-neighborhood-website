import { describe, expect, it } from 'vitest'

import { PUBLISHER_LIMITS } from '../../domain/autoPublish'
import { postNumber, publishedEarlier, publisherHarness } from '../../testing/publisherHarness'

/*
 * The publisher's claim on a review (#1976): a review is claimed in one conditional write before
 * its item is published, so of two runners only one publishes it; a publish that throws gives the
 * claim back, one whose item went live unconfirmed keeps it, and one that went through counts
 * toward the day's share whatever settling it does. The claims a stopped pass left behind:
 * `recoverClaims.test.ts`.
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
