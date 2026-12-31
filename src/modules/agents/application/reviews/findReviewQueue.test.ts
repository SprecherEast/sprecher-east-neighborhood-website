import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { RichTextValue } from '@/platform/lib'

import {
  FILED_EVENT,
  FILED_POST,
  type ReviewHarness,
  reviewHarness,
  REVIEWER,
  SCOUT,
} from '../../testing/reviewHarness'

/*
 * The reviewer's queue (#2043), on the fakes (`testing/reviewHarness.ts`): the waiting drafts a
 * separate reviewer may judge, as packets bound to the version read. The Payload desks behind it
 * are held to the same contract (`src/platform/lib/testing/suggestionsReviewContract.ts`).
 */

let h: ReviewHarness

beforeEach(() => {
  h = reviewHarness()
})

describe('the reviewer’s queue', () => {
  it('gives each waiting draft as a packet bound to the version it was read from', async () => {
    const postId = await h.file()
    const eventId = await h.file(FILED_EVENT)
    const post = await h.posts.desk.read(postId)
    expect(await h.queue()).toEqual([
      expect.objectContaining({
        collection: 'events',
        id: eventId,
        title: 'Tree lighting',
        event: { day: '2026-12-20', timeStart: '17:00', timeEnd: '19:00', registrationUrl: null },
      }),
      {
        collection: 'posts',
        id: postId,
        title: FILED_POST.title,
        version: post?.state.latestVersion,
        summary: FILED_POST.summary,
        bodyMarkdown: 'Pickup moves [one day later](https://www.cityofmadison.com/streets).',
        categoryIds: ['c1'],
        coverId: '20',
        previewImageId: null,
        source: {
          name: FILED_POST.sourceName,
          url: FILED_POST.sourceUrl,
          externalId: FILED_POST.externalId,
        },
        activeUntil: null,
        event: null,
      },
    ])
  })

  it('gives a post’s last current day, and none for an event (#2206)', async () => {
    await h.file({ ...FILED_POST, currentUntil: '2026-12-26' })
    await h.file(FILED_EVENT)
    expect(
      (await h.queue()).map(({ collection, activeUntil }) => [collection, activeUntil]),
    ).toEqual([
      ['events', null],
      ['posts', '2026-12-26'],
    ])
  })

  it('never names the run or the account that filed a draft', async () => {
    await h.file()
    const [packet] = await h.queue()
    expect(JSON.stringify(packet)).not.toContain('scout-1')
    expect(Object.keys(packet ?? {})).not.toContain('agentRunId')
  })

  it('takes events and posts in turn, newest first, and gives at most the limit', async () => {
    const posts = [
      await h.file(),
      await h.file({ ...FILED_POST, externalId: 'x:2', contentHash: '2'.repeat(64) }),
    ]
    const event = await h.file(FILED_EVENT)
    expect((await h.queue()).map(({ collection, id }) => `${collection} ${id}`)).toEqual([
      `events ${event}`,
      `posts ${posts[1]}`,
      `posts ${posts[0]}`,
    ])
    expect(await h.queue(2)).toHaveLength(2)
    expect(await h.queue(0)).toEqual([])
  })

  it('leaves out a draft the caller filed itself, or whose filer can’t be read', async () => {
    const reviewersOwn = await h.file(FILED_POST, 'reviewer-1')
    await h.file({ ...FILED_POST, externalId: 'x:3', contentHash: '3'.repeat(64) }, 'ownerless-1')
    await h.file({ ...FILED_POST, externalId: 'x:4', contentHash: '4'.repeat(64) }, 'gone-1')
    expect(await h.queue()).toEqual([])
    // Another agent may review it; the drafts no stored run owns stay out for everyone
    expect((await h.queue(10, SCOUT)).map(({ id }) => id)).toEqual([reviewersOwn])
  })

  it('leaves out a draft that is no longer waiting', async () => {
    const id = await h.file()
    await h.posts.desk.publish(id, { decision: 'Published.', approve: true })
    expect(await h.queue()).toEqual([])
  })

  it('leaves out a draft with no version to bind a review to', async () => {
    const unbound = reviewHarness({ historyUnreadable: true })
    await unbound.file()
    expect(await unbound.queue()).toEqual([])
  })

  it('leaves out a draft whose body can’t be written whole as Markdown', async () => {
    await h.file({ ...FILED_POST, body: {} as RichTextValue })
    expect(await h.queue()).toEqual([])
  })

  it('reads nothing for a caller the MCP address did not check', async () => {
    await h.file()
    const waiting = vi.spyOn(h.posts.desk, 'waiting')
    expect(await h.queue(10, null)).toEqual([])
    expect(await h.queue(10, { ...REVIEWER, credential: null })).toEqual([])
    expect(waiting).not.toHaveBeenCalled()
  })
})
