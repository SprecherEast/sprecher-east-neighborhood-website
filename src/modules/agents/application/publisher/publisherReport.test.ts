import { describe, expect, it } from 'vitest'

import { LINK_HOLD, PUBLISHER_HOLD } from '../../domain/autoPublish'
import { PASSED_LIVE_CHECK } from '../../domain/publisherReport'
import {
  CLOCK,
  EVENT,
  LINKED_PAGE,
  POST,
  postNumber,
  publisherHarness,
  SITE,
} from '../../testing/publisherHarness'
import { decisionsOfRun } from './publisherReport'

/*
 * What the scout's report reads of the site's publisher (#1977), on fakes: every item one of its
 * runs filed that the publisher published, held, or took back after its live check, each once,
 * with the live address of what is still up. That a run reads only its own items is the review
 * log's contract (`liveCheckLogContract`).
 */

/** The run `scout-1`, as the fake run log stores it. */
const RUN = '1'
const LATER = { now: new Date(CLOCK.now.getTime() + 15 * 60_000), today: CLOCK.today }

describe('decisionsOfRun', () => {
  it('lists every publish and hold of the run’s items, a publish with its live address, nothing undecided', async () => {
    const h = publisherHarness()
    const live = await h.ready(postNumber(1))
    const held = await h.ready(postNumber(2), { picture: null })
    h.settings.switchOn = false
    await h.pass()
    expect(await decisionsOfRun(h.stores, RUN)).toEqual([])
    h.settings.switchOn = true
    await h.pass()

    const entries = await decisionsOfRun(h.stores, RUN)
    expect(entries.map((entry) => entry.id).sort()).toEqual([live, held].sort())
    expect(entries.find((entry) => entry.id === live)).toMatchObject({
      outcome: 'published',
      title: postNumber(1).title,
      address: `${SITE}/posts/${postNumber(1).slug}`,
      at: CLOCK.now.toISOString(),
    })
    expect(entries.find((entry) => entry.id === live)?.reasons).toContain(PASSED_LIVE_CHECK.toCome)
    expect(entries.find((entry) => entry.id === held)).toMatchObject({
      outcome: 'held',
      address: null,
      reasons: [PUBLISHER_HOLD.noPicture],
    })
  })

  it('lists an item its live check took back, with the reason, and no address', async () => {
    const h = publisherHarness()
    const id = await h.ready()
    await h.pass()
    h.verdicts.set(LINKED_PAGE, { verdict: 'broken', status: 404 })
    await h.checkLive(LATER)
    expect(await decisionsOfRun(h.stores, RUN)).toEqual([
      {
        outcome: 'taken-back',
        collection: 'posts',
        id,
        title: POST.title,
        at: LATER.now.toISOString(),
        address: null,
        reasons: [LINK_HOLD.broken],
      },
    ])
  })

  it('gives an event its address under events (#1977)', async () => {
    const h = publisherHarness()
    const id = await h.ready(EVENT)
    await h.pass()
    expect(await decisionsOfRun(h.stores, RUN)).toEqual([
      expect.objectContaining({
        outcome: 'published',
        collection: 'events',
        id,
        address: `${SITE}/events/${EVENT.slug}`,
      }),
    ])
  })

  it('gives no address for a publish no longer live, and nothing for a run with no decisions', async () => {
    const h = publisherHarness()
    const id = await h.ready()
    await h.pass()
    await h.posts.desk.takeBack(id, { decision: 'Taken back by staff.' })
    const [entry] = await decisionsOfRun(h.stores, RUN)
    expect(entry).toMatchObject({ outcome: 'published', address: null })
    expect(await decisionsOfRun(h.stores, '2')).toEqual([])
  })
})
