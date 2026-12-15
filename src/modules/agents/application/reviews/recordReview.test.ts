import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ItemId } from '@/platform/lib'

import { ROUTINE } from '../../domain/publishRule.fixtures'
import { readReviewJudgment } from '../../domain/review'
import { REVIEWED } from '../../domain/review.fixtures'
import {
  FILED_EVENT,
  FILED_POST,
  type ReviewHarness,
  reviewHarness,
  REVIEWER,
  SCOUT,
} from '../../testing/reviewHarness'

/*
 * Recording a separate review (#2043), on the fakes (`testing/reviewHarness.ts`): every refusal in
 * its order, then what is kept. The same refusals through Payload's real stores, and the collection
 * no API write reaches, are `testing/agentReviews.payload.test.ts`.
 */

let h: ReviewHarness
let post: ItemId

beforeEach(async () => {
  h = reviewHarness()
  post = await h.file()
})

const AT = new Date('2026-12-14T12:00:00.000Z')

describe('a review that is refused, and keeps nothing', () => {
  afterEach(() => {
    expect(h.reviews.reviews).toEqual([])
  })

  it('from a caller the MCP address did not check, as not found', async () => {
    const input = await h.inputFor(post)
    expect(await h.record(input, null)).toEqual({ refused: 'not-found' })
    expect(await h.record(input, { ...REVIEWER, credential: null })).toEqual({
      refused: 'not-found',
    })
  })

  it.each([
    ['a reviewer it names, which is the server’s to say', { reviewer: '99' }],
    ['a status it names', { status: 'published' }],
    ['any other extra field', { note: 'Looks fine.' }],
    ['no version', { version: undefined }],
    ['an id that is not text', { id: 7 }],
    ['another collection', { collection: 'pages' }],
  ])('with %s, as invalid', async (_, change) => {
    expect(await h.record({ ...(await h.inputFor(post)), ...change })).toEqual({
      refused: 'invalid',
    })
  })

  it.each([
    ['the filing agent’s own stages', ROUTINE],
    ['a stage missing', { ...REVIEWED, stages: REVIEWED.stages.slice(1) }],
    ['no judgment', undefined],
  ])('with %s, as unreadable', async (_, judgment) => {
    expect(await h.record({ ...(await h.inputFor(post)), judgment })).toEqual({
      refused: 'unreadable',
    })
  })

  it('naming an unknown id or a wrong title, with the same answer', async () => {
    const input = await h.inputFor(post)
    expect(await h.record({ ...input, id: '999' })).toEqual({ refused: 'not-found' })
    expect(await h.record({ ...input, title: 'Another title' })).toEqual({ refused: 'not-found' })
    expect(await h.record({ ...input, collection: 'events' })).toEqual({ refused: 'not-found' })
  })

  it('naming an item that is no longer waiting, as not found', async () => {
    const input = await h.inputFor(post)
    await h.posts.desk.publish(post, { decision: 'Published.', approve: true })
    expect(await h.record(input)).toEqual({ refused: 'not-found' })
  })

  it('from the filing agent’s own account, whatever else is right', async () => {
    expect(await h.record(await h.inputFor(post), SCOUT)).toEqual({ refused: 'not-separate' })
  })

  it.each([
    ['has no owner', 'ownerless-1'],
    ['is no longer stored', 'gone-1'],
  ])('on an item whose filing run %s, since separation can’t be shown', async (_, run) => {
    const id = await h.file({ ...FILED_POST, externalId: 'x:5', contentHash: '5'.repeat(64) }, run)
    expect(await h.record(await h.inputFor(id))).toEqual({ refused: 'not-separate' })
  })

  it('bound to a version that is no longer the latest', async () => {
    const input = await h.inputFor(post)
    await h.posts.desk.saveDraft(
      post,
      { summary: 'Changed.' },
      { decision: 'Edited.', versionOnly: false },
    )
    expect(await h.record(input)).toEqual({ refused: 'stale' })
    expect(await h.record({ ...input, version: 'v-made-up' })).toEqual({ refused: 'stale' })
  })

  it('on a store that can’t say which version is the latest', async () => {
    h = reviewHarness({ historyUnreadable: true })
    const id = await h.file()
    expect(await h.record({ ...(await h.inputFor(id)), version: 'null' })).toEqual({
      refused: 'stale',
    })
  })
})

describe('a review that is kept', () => {
  it('is pending, with the reviewer, filing run and time the server knows', async () => {
    const input = await h.inputFor(post)
    const answer = await h.record({ ...input, title: `  ${input.title} ` }, REVIEWER, AT)
    expect(answer).toEqual({ status: 'recorded', id: '1' })
    expect(await h.reviews.pendingOf({ collection: 'posts', item: post })).toEqual({
      id: '1',
      status: 'pending',
      collection: 'posts',
      item: post,
      title: FILED_POST.title,
      version: input.version,
      judgment: readReviewJudgment(REVIEWED),
      reviewer: REVIEWER.id,
      filingRun: '1',
      at: AT.toISOString(),
    })
  })

  it('keeps a judgment that is not routine: holding is the publisher’s to decide', async () => {
    const held = { ...REVIEWED, verdict: 'safety' }
    expect(await h.record({ ...(await h.inputFor(post)), judgment: held })).toMatchObject({
      status: 'recorded',
    })
  })

  it('reviews an event the same way', async () => {
    const event = await h.file(FILED_EVENT)
    expect(await h.record(await h.inputFor(event, 'events'))).toMatchObject({ status: 'recorded' })
  })

  it('supersedes the item’s pending review', async () => {
    const input = await h.inputFor(post)
    const first = await h.record(input, REVIEWER, AT)
    const later = new Date('2026-12-14T13:00:00.000Z')
    const second = await h.record(
      { ...input, judgment: { ...REVIEWED, verdict: 'uncertain' } },
      REVIEWER,
      later,
    )
    expect(
      h.reviews.reviews.map(({ id, status, decidedAt }) => ({ id, status, decidedAt })),
    ).toEqual([
      { id: (first as { id: ItemId }).id, status: 'superseded', decidedAt: later.toISOString() },
      { id: (second as { id: ItemId }).id, status: 'pending', decidedAt: null },
    ])
  })

  it('reads the filing run’s stored id only after every check has passed', async () => {
    const runsNamed = vi.spyOn(h.runLog, 'runsNamed')
    await h.record(await h.inputFor(post), SCOUT)
    expect(runsNamed).not.toHaveBeenCalled()
    await h.record(await h.inputFor(post))
    expect(runsNamed).toHaveBeenCalledWith({ runIds: ['scout-1'] })
  })
})
