import { describe, expect, it } from 'vitest'

import { PUBLISHER_HOLD } from '../../domain/autoPublish'
import { HOLD } from '../../domain/publishRule'
import { CLOCK, hoursLater, postNumber, publisherHarness } from '../../testing/publisherHarness'
import { REVIEWER } from '../../testing/reviewHarness'

/*
 * The publisher's off switches (#1976): the Admin switch stops a pass before it reads an item, and
 * again right before each publish; the reviewer's client, read on every pass and again right before
 * each publish, holds its reviews once it is off, expired or no longer holds `review`; and the
 * categories listed, read again right before each publish too.
 */

describe('the Admin switch (Agents > Publish rule), the off switch', () => {
  it('leaves every review pending while off, and publishes on the first pass after it is on', async () => {
    const h = publisherHarness()
    const id = await h.ready()
    h.settings.switchOn = false
    expect(await h.pass()).toEqual({
      published: [],
      held: [],
      waiting: [],
      recovered: [],
      liveUnreviewed: [],
      stopped: 'switch-off',
    })
    expect(h.reviewOf(id)).toMatchObject({ status: 'pending', attempts: 0 })
    expect(h.asked).toEqual([])
    expect((await h.read(id))?.state.liveStatus).toBe('draft')

    h.settings.switchOn = true
    expect((await h.pass()).published).toEqual([h.reviewOf(id)?.id])
    expect((await h.read(id))?.state.liveStatus).toBe('published')
  })

  it('is read again before each publish: switched off between items, the next is not published', async () => {
    const h = publisherHarness()
    const first = await h.ready(postNumber(1))
    const second = await h.ready(postNumber(2))
    const { publish } = h.posts.desk
    h.stores.desks.posts = {
      ...h.posts.desk,
      async publish(id, how) {
        const answer = await publish(id, how)
        h.settings.switchOn = false
        return answer
      },
    }
    const pass = await h.pass()
    expect(pass).toEqual({
      published: [h.reviewOf(first)?.id],
      held: [],
      waiting: [],
      recovered: [],
      liveUnreviewed: [],
      stopped: 'switch-off',
    })
    expect(h.reviewOf(second)).toMatchObject({ status: 'pending', attempts: 0 })
    expect((await h.read(second))?.state.liveStatus).toBe('draft')
  })

  it('is read again after the links: switched off while they are asked, nothing is published', async () => {
    const h = publisherHarness()
    const id = await h.ready()
    const { check } = h.stores.links
    h.stores.links = {
      async check(urls) {
        h.settings.switchOn = false
        return check(urls)
      },
    }
    expect((await h.pass()).stopped).toBe('switch-off')
    expect(h.reviewOf(id)).toMatchObject({ status: 'pending', attempts: 0 })
    expect((await h.read(id))?.state.liveStatus).toBe('draft')
  })

  it('holds a review that waited past its 72 hours while the switch was off', async () => {
    const h = publisherHarness()
    const id = await h.ready()
    h.settings.switchOn = false
    await h.pass(hoursLater(24))
    h.settings.switchOn = true
    await h.pass(hoursLater(72))
    expect(h.reviewOf(id)).toMatchObject({ status: 'held', reasons: [PUBLISHER_HOLD.tooOld] })
  })
})

describe('the reviewer’s client, read again on the next pass', () => {
  it.each([
    ['review unticked', { scopes: ['read'] }],
    ['switched off', { enabled: false }],
    ['expired', { expiresAt: new Date(CLOCK.now.getTime() + 3600_000) }],
  ])('holds a review that waited while the client had %s', async (_, change) => {
    const h = publisherHarness()
    const id = await h.ready()
    h.settings.switchOn = false
    await h.pass()
    const [client] = h.clients.get(REVIEWER.id) ?? []
    if (client) Object.assign(client, change)
    h.settings.switchOn = true
    await h.pass(hoursLater(2))
    expect(h.reviewOf(id)).toMatchObject({ status: 'held', reasons: [PUBLISHER_HOLD.reviewer] })
    expect((await h.read(id))?.state.liveStatus).toBe('draft')
  })

  it('is read again right before publishing: switched off while the links are asked, it holds', async () => {
    const h = publisherHarness()
    const id = await h.ready()
    const { check } = h.stores.links
    h.stores.links = {
      async check(urls) {
        const [client] = h.clients.get(REVIEWER.id) ?? []
        if (client) client.enabled = false
        return check(urls)
      },
    }
    await h.pass()
    expect(h.reviewOf(id)).toMatchObject({ status: 'held', reasons: [PUBLISHER_HOLD.reviewer] })
    expect((await h.read(id))?.state.liveStatus).toBe('draft')
  })

  it('reads the categories listed again right before publishing: one taken off meanwhile holds it', async () => {
    const h = publisherHarness()
    const id = await h.ready()
    const { check } = h.stores.links
    h.stores.links = {
      async check(urls) {
        h.settings.categories = ['library']
        return check(urls)
      },
    }
    await h.pass()
    expect(h.reviewOf(id)).toMatchObject({ status: 'held', reasons: [HOLD.category] })
    expect((await h.read(id))?.state.liveStatus).toBe('draft')
  })

  it('holds a review whose reviewer also got suggest, so it no longer holds review', async () => {
    const h = publisherHarness()
    const id = await h.ready()
    const [client] = h.clients.get(REVIEWER.id) ?? []
    if (client) client.scopes = ['read', 'review', 'suggest']
    await h.pass()
    expect(h.reviewOf(id)?.reasons).toEqual([PUBLISHER_HOLD.reviewer])
  })
})
