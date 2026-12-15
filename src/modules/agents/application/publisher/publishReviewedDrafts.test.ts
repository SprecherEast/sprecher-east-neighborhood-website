import { describe, expect, it } from 'vitest'

import { PUBLISHER_HOLD } from '../../domain/autoPublish'
import { onRequestDecision, takenBackDecision } from '../../domain/publishOnRequest'
import { HOLD } from '../../domain/publishRule'
import { REVIEWED } from '../../domain/review.fixtures'
import {
  CLOCK,
  EVENT,
  expectHeld,
  LIBRARY_PICTURE,
  LINKED_PAGE,
  POST,
  type PublisherHarness,
  publisherHarness,
} from '../../testing/publisherHarness'
import { REVIEWER } from '../../testing/reviewHarness'

/*
 * The publisher's checks of a review (#1976), one condition at a time, on fakes: every condition in
 * place publishes the item through its review desk; taking one away keeps it a draft, with that
 * reason on the item's one decision line and on its review, settled as held (`expectHeld`). The
 * item's own checks: `publishReviewedDrafts.item.test.ts`; the pass's own rules (the limits, the
 * retries, text that tries to steer it): `publishReviewedDrafts.pass.test.ts`; the Admin switch and
 * the reviewer's access, read again before each publish: `publishReviewedDrafts.switch.test.ts`;
 * the claim that settles each review once: `publishReviewedDrafts.claim.test.ts`.
 */

describe('a reviewed draft with every condition in place', () => {
  it('is published through its review desk, approved, with one line naming its review', async () => {
    const h = publisherHarness()
    const id = await h.ready()
    const pass = await h.pass()
    const review = h.reviewOf(id)
    expect(pass).toEqual({
      published: [review?.id],
      held: [],
      waiting: [],
      recovered: [],
      liveUnreviewed: [],
      stopped: null,
    })
    expect(review).toMatchObject({ status: 'published', decidedAt: CLOCK.now.toISOString() })
    const item = await h.read(id)
    expect(item?.state).toMatchObject({ liveStatus: 'published', moderationStatus: 'approved' })
    expect(item?.state.publishDecision?.split('\n').at(-1)).toBe(
      `Published by the site's publisher after a separate review (review ${review?.id}, reviewer account ${REVIEWER.id}, ${CLOCK.now.toISOString()}).`,
    )
    // Every web link it shows is asked now: the text's and the source's
    expect(h.asked).toEqual([[LINKED_PAGE, POST.sourceUrl]])
  })

  it('publishes an event too, its registration link asked with the rest', async () => {
    const h = publisherHarness()
    const id = await h.ready(EVENT)
    await h.events.desk.saveDraft(
      id,
      { registrationUrl: 'https://www.cityofmadison.com/parks/register' },
      { decision: 'Registration link added.', versionOnly: false },
    )
    const review = await h.record(await h.inputFor(id, 'events'))
    expect(review).toMatchObject({ status: 'recorded' })
    const pass = await h.pass()
    expect(pass.published).toHaveLength(1)
    expect((await h.read(id, 'events'))?.state.liveStatus).toBe('published')
    expect(h.asked[0]).toContain('https://www.cityofmadison.com/parks/register')
  })
})

describe('the reviewer’s connection, read on every pass', () => {
  it.each([
    ['has no client', (h: PublisherHarness) => h.clients.delete(REVIEWER.id)],
    ['had review unticked', (h: PublisherHarness) => set(h, { scopes: ['read'] })],
    ['was switched off', (h: PublisherHarness) => set(h, { enabled: false })],
    ['expired', (h: PublisherHarness) => set(h, { expiresAt: new Date(CLOCK.now.getTime() - 1) })],
    ['was moved to another account', (h: PublisherHarness) => set(h, { agentId: '12' })],
    ['is no longer an agent', (h: PublisherHarness) => h.agents.delete(REVIEWER.id)],
  ])('holds it when the reviewer %s', async (_, change) => {
    const h = publisherHarness()
    const id = await h.ready()
    change(h)
    await expectHeld(h, id, PUBLISHER_HOLD.reviewer)
  })

  /** Changes the reviewer's one client. */
  function set(h: PublisherHarness, change: Record<string, unknown>) {
    const [client] = h.clients.get(REVIEWER.id) ?? []
    if (client) Object.assign(client, change)
  }
})

describe('a current review', () => {
  it('holds an item saved after its review', async () => {
    const h = publisherHarness()
    const id = await h.ready()
    await h.posts.desk.saveDraft(
      id,
      { summary: 'Edited.' },
      { decision: 'Edited.', versionOnly: false },
    )
    await expectHeld(h, id, PUBLISHER_HOLD.stale)
  })

  it('holds a review more than 72 hours old', async () => {
    const h = publisherHarness()
    const id = await h.ready()
    const later = new Date(Date.parse('2026-12-14T12:00:00.000Z') + 72 * 3600_000 + 1)
    await h.pass({ now: later, today: '2026-12-17' })
    expect(h.reviewOf(id)?.reasons).toContain(PUBLISHER_HOLD.tooOld)
  })

  it('holds a review too old before reading anything, even when every store and check fails', async () => {
    const h = publisherHarness()
    const id = await h.ready()
    const down = async (): Promise<never> => {
      throw new Error('down')
    }
    h.stores.desks.posts = { ...h.posts.desk, read: down, markdownOf: down, publish: down }
    h.stores.reviewers = { clientsActingAs: down }
    h.stores.accounts = { isAgent: down }
    h.stores.runLog = { ownerOf: down }
    h.stores.categories = { findByIds: down }
    h.stores.pictures = { isApproved: down }
    h.stores.links = { check: down }
    const later = new Date(Date.parse('2026-12-14T12:00:00.000Z') + 72 * 3600_000 + 1)
    const pass = await h.pass({ now: later, today: '2026-12-17' })
    expect(pass.held).toEqual([h.reviewOf(id)?.id])
    expect(h.reviewOf(id)).toMatchObject({ status: 'held', reasons: [PUBLISHER_HOLD.tooOld] })
  })

  it('holds an item that is gone, and writes nothing on it', async () => {
    const h = publisherHarness()
    const id = await h.ready()
    h.stores.desks.posts = { ...h.posts.desk, read: async () => null }
    const pass = await h.pass()
    expect(pass.held).toHaveLength(1)
    expect(h.reviewOf(id)?.reasons).toEqual([PUBLISHER_HOLD.gone])
  })
})

describe('a complete routine judgment of the four stages', () => {
  /** A ready post whose stored review says `judgment` instead. */
  async function judged(judgment: unknown) {
    const h = publisherHarness()
    const id = await h.ready()
    const review = h.reviewOf(id)
    if (review) review.judgment = judgment as never
    return { h, id }
  }
  const stage = (verdict: string) =>
    REVIEWED.stages.map((each, i) => (i === 0 ? { ...each, verdict } : each))

  it.each([
    ['unreadable', { verdict: 'routine' }, [PUBLISHER_HOLD.notReviewed, HOLD.unreadable]],
    [
      'missing a stage',
      { ...REVIEWED, stages: REVIEWED.stages.slice(1) },
      [PUBLISHER_HOLD.notReviewed],
    ],
    ['against another safety definition', { ...REVIEWED, definition: 99 }, [HOLD.definition]],
    ['not routine', { ...REVIEWED, verdict: 'uncertain' }, [HOLD.notRoutine]],
    ['with a stage not routine', { ...REVIEWED, stages: stage('safety') }, [HOLD.stage]],
    ['on a sensitive topic', { ...REVIEWED, topics: ['money'] }, [HOLD.topic]],
    ['with a review flag', { ...REVIEWED, flags: ['unverified-claim'] }, [HOLD.flag]],
  ])('holds a judgment %s', async (_, judgment, reasons) => {
    const { h, id } = await judged(judgment)
    const item = await expectHeld(h, id, reasons[0] ?? '')
    for (const reason of reasons) expect(item?.state.publishDecision).toContain(reason)
  })
})

/** A second post, not a duplicate of `POST`. */
const ANOTHER_POST = {
  ...POST,
  externalId: 'city-streets-holiday-collection:2027-01-01',
  contentHash: 'f'.repeat(64),
}

describe('a separate reviewer and a new suggestion', () => {
  it('holds an item filed on the reviewer’s own run', async () => {
    const h = publisherHarness()
    // The reviewer's own draft can't be reviewed through the use case: write its review directly
    const filed = await h.file(POST, 'reviewer-1')
    await h.reviews.record({
      collection: 'posts',
      item: filed,
      title: POST.title,
      version: (await h.read(filed))?.state.latestVersion ?? '',
      judgment: REVIEWED as never,
      reviewer: REVIEWER.id,
      filingRun: '2',
      at: '2026-12-14T12:00:00.000Z',
    })
    await expectHeld(h, filed, PUBLISHER_HOLD.sameAgent)
  })

  it('holds an item whose filing run has no owner', async () => {
    const h = publisherHarness()
    const filed = await h.file(POST, 'ownerless-1')
    const item = await h.read(filed)
    await h.reviews.record({
      collection: 'posts',
      item: filed,
      title: POST.title,
      version: item?.state.latestVersion ?? '',
      judgment: REVIEWED as never,
      reviewer: REVIEWER.id,
      filingRun: '3',
      at: '2026-12-14T12:00:00.000Z',
    })
    await expectHeld(h, filed, PUBLISHER_HOLD.sameAgent)
  })

  it('holds an item no run filed', async () => {
    const h = publisherHarness()
    const id = await h.ready()
    const { read } = h.posts.desk
    h.stores.desks.posts = {
      ...h.posts.desk,
      read: async (each) => {
        const item = await read(each)
        return item && { ...item, provenance: { ...item.provenance, agentRunId: null } }
      },
    }
    await expectHeld(h, id, PUBLISHER_HOLD.noRun)
  })

  it('holds an item that was live before, and an item no longer waiting under that title', async () => {
    const h = publisherHarness()
    const id = await h.file(POST)
    await h.posts.desk.publish(id, { decision: onRequestDecision(1, new Date()), approve: false })
    await h.posts.desk.takeBack(id, { decision: takenBackDecision(1, new Date()) })
    await h.posts.desk.saveDraft(
      id,
      { coverId: LIBRARY_PICTURE, previewImageId: LIBRARY_PICTURE },
      { decision: 'Pictures set.', versionOnly: false },
    )
    expect(await h.record(await h.inputFor(id))).toMatchObject({ status: 'recorded' })
    await expectHeld(h, id, PUBLISHER_HOLD.wasLive)

    const live = await h.ready(ANOTHER_POST)
    await h.posts.desk.publish(live, { decision: 'Published in Admin.', approve: true })
    const review = h.reviewOf(live)
    if (review) review.version = (await h.read(live))?.state.latestVersion ?? ''
    await h.pass()
    expect(h.reviewOf(live)?.reasons).toContain(PUBLISHER_HOLD.notWaiting)
  })
})
