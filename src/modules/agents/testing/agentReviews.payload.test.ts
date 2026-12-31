import { beforeAll, describe, expect, it, vi } from 'vitest'

import type { PostChanges, PostDraft, SuggestedItem } from '@/platform/lib'
import { sharedDraft } from '@/platform/payload/suggestionFields'
import { payloadSuggestions } from '@/platform/payload/suggestionStore'
import {
  type Account,
  createAccount,
  requestAs,
  signIn,
} from '@/platform/payload/testing/inMemoryPayload'
import { restRequest } from '@/platform/payload/testing/restRequest'

import { recordReview } from '../application/reviews/recordReview'
import type { Caller } from '../domain/caller'
import { REVIEWED } from '../domain/review.fixtures'
import { bootPublishRule, type PublishRuleHarness, RUN_ID } from './publishRuleHarness'

/** What Payload's `Forbidden` error looks like; this layer may not import Payload's runtime. */
const FORBIDDEN = { name: 'Forbidden', status: 403 }

// The site refreshes its pages after a save, which needs Next.js; here it is a no-op
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))

/*
 * The review log on Payload (#2043), on in-memory SQLite: drafts filed through the real MCP handler
 * by the agent `claude` on its run, reviewed through `recordReview` on the adapter's run log and
 * review log. Every refusal stores nothing; a kept review supersedes the pending one and shows
 * under the filing run, for staff only; and no API write reaches the collection, admins included.
 * The review desk is the kernel's Payload store read through a stand-in for News's mapping, which
 * this module may not import; `read` maps only the draft, and the rules read its state.
 */

const desk = payloadSuggestions<SuggestedItem, PostDraft, PostChanges>({
  collection: 'posts',
  toStored: () => null,
  toDraft: (doc) => ({
    ...sharedDraft(doc),
    summary: '',
    previewSummary: null,
    currentUntil: null,
  }),
  toStoredChanges: () => null,
})

let h: PublishRuleHarness
let reviewer: Account
let editor: Account
let filer: Account
let post: { id: string; title: string; version: string }

const callerOf = (account: Account): Caller => ({
  id: String(account.id),
  scopes: ['read'],
  credential: 'oauth',
})

/** `recordReview` as `account`, on the stores `cms.ts` will bind for its request. */
async function record(input: unknown, account: Account = reviewer, at = new Date()) {
  const req = await requestAs(h.payload, account)
  const { agentsAdapter } = await import('../data/adapter')
  return recordReview(
    {
      desks: { posts: desk(req).desk, events: { read: async () => null } },
      runLog: agentsAdapter.runLogFor(req),
      reviews: agentsAdapter.reviewLogFor(req),
    },
    callerOf(account),
    input,
    at,
  )
}

/** A post filed by `claude` on its run, and the version a reviewer reads. */
async function filePost() {
  const answer = await h.answerOf(h.item())
  const req = await requestAs(h.payload)
  const item = await desk(req).desk.read(String(answer.id))
  if (!item?.state.latestVersion) throw new Error('The filed post has no version')
  return { id: String(answer.id), title: item.state.title, version: item.state.latestVersion }
}

const inputFor = (item: typeof post) => ({
  collection: 'posts',
  id: item.id,
  title: item.title,
  version: item.version,
  judgment: REVIEWED,
})

const reviewsOf = async (id: string) =>
  (
    await h.payload.find({
      collection: 'agent-reviews',
      where: { itemId: { equals: Number(id) } },
      sort: 'id',
      depth: 0,
      overrideAccess: true,
    })
  ).docs

beforeAll(async () => {
  h = await bootPublishRule()
  filer = h.agent
  reviewer = await createAccount(h.payload, 'agent', 'reviewer')
  editor = await createAccount(h.payload, 'editor', 'eda')
  post = await filePost()
})

describe('a review that is refused stores nothing', () => {
  it.each([
    ['from the account that filed the draft', () => record(inputFor(post), filer), 'not-separate'],
    ['naming an unknown id', () => record({ ...inputFor(post), id: '99999' }), 'not-found'],
    ['naming a wrong title', () => record({ ...inputFor(post), title: 'Other' }), 'not-found'],
    ['naming who reviewed it', () => record({ ...inputFor(post), reviewer: '1' }), 'invalid'],
    [
      'with the filing agent’s judgment',
      () => record({ ...inputFor(post), judgment: h.item().judgment }),
      'unreadable',
    ],
  ])('%s', async (_, call, refused) => {
    expect(await call()).toEqual({ refused })
    expect(await reviewsOf(post.id)).toEqual([])
  })

  it('bound to a version a later save replaced', async () => {
    const stale = await filePost()
    await h.payload.update({
      collection: 'posts',
      id: Number(stale.id),
      data: { title: `${stale.title} (edited)` },
      draft: true,
      overrideAccess: true,
      context: { disableRevalidate: true },
    })
    expect(await record({ ...inputFor(stale), title: `${stale.title} (edited)` })).toEqual({
      refused: 'stale',
    })
    expect(await reviewsOf(stale.id)).toEqual([])
  })
})

describe('a review that is kept', () => {
  it('is pending, by the server’s reviewer and the filing run, and supersedes the pending one', async () => {
    const first = await record(inputFor(post), reviewer, new Date('2026-12-14T12:00:00.000Z'))
    const second = await record(inputFor(post), reviewer, new Date('2026-12-14T13:00:00.000Z'))
    const run = (
      await h.payload.find({
        collection: 'agent-runs',
        where: { runId: { equals: RUN_ID } },
        overrideAccess: true,
      })
    ).docs[0]
    expect([first, second]).toEqual([
      { status: 'recorded', id: expect.any(String) },
      { status: 'recorded', id: expect.any(String) },
    ])
    expect(await reviewsOf(post.id)).toEqual([
      expect.objectContaining({
        status: 'superseded',
        decidedAt: '2026-12-14T13:00:00.000Z',
        reviewer: reviewer.id,
        filingRun: run?.id,
      }),
      expect.objectContaining({
        status: 'pending',
        decidedAt: null,
        version: post.version,
        itemCollection: 'posts',
        reviewedAt: '2026-12-14T13:00:00.000Z',
      }),
    ])
  })

  it('shows under the run that filed the item, to staff only', async () => {
    const runs = (account: Account) =>
      h.payload.find({
        collection: 'agent-runs',
        where: { runId: { equals: RUN_ID } },
        user: account,
        overrideAccess: false,
      })
    const [ownRun] = (await runs(h.admin)).docs
    expect(ownRun?.reviews?.docs).toHaveLength(2)
    const [asFiler] = (await runs(filer)).docs
    expect(asFiler?.runId).toBe(RUN_ID)
    expect(asFiler?.reviews?.docs ?? []).toEqual([])
  })
})

describe('the collection', () => {
  const asApi = (user: Account) => ({ user, overrideAccess: false, depth: 0 }) as const

  it('is read by admins and editors, and by no agent', async () => {
    expect(
      (await h.payload.find({ collection: 'agent-reviews', ...asApi(h.admin) })).totalDocs,
    ).toBe(2)
    expect(
      (await h.payload.find({ collection: 'agent-reviews', ...asApi(editor) })).totalDocs,
    ).toBe(2)
    for (const agent of [reviewer, filer]) {
      await expect(
        h.payload.find({ collection: 'agent-reviews', ...asApi(agent) }),
      ).rejects.toMatchObject(FORBIDDEN)
    }
  })

  it('takes no API write from anyone, admins included', async () => {
    const [kept] = await reviewsOf(post.id)
    if (!kept) throw new Error('No review to write to')
    const forged = { ...kept, id: undefined, status: 'published' as const, version: 'forged' }
    for (const user of [h.admin, editor, reviewer, filer]) {
      await expect(
        h.payload.create({ collection: 'agent-reviews', data: forged, ...asApi(user) }),
      ).rejects.toMatchObject(FORBIDDEN)
      await expect(
        h.payload.update({
          collection: 'agent-reviews',
          id: kept.id,
          data: { status: 'published' },
          ...asApi(user),
        }),
      ).rejects.toMatchObject(FORBIDDEN)
      await expect(
        h.payload.delete({ collection: 'agent-reviews', id: kept.id, ...asApi(user) }),
      ).rejects.toMatchObject(FORBIDDEN)
    }
    const token = await signIn(h.payload, h.admin)
    const path = ['agent-reviews']
    const rest = [
      await restRequest(h.config, 'POST', path, { body: forged, token }),
      await restRequest(h.config, 'PATCH', [...path, String(kept.id)], {
        body: { status: 'published' },
        token,
      }),
      await restRequest(h.config, 'DELETE', [...path, String(kept.id)], { token }),
    ]
    expect(rest.map((response) => response.status)).toEqual([403, 403, 403])
    expect(await reviewsOf(post.id)).toEqual([kept, expect.objectContaining({ status: 'pending' })])
  })
})
