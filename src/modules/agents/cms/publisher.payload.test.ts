import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { type Account, createAccount } from '@/platform/payload/testing/inMemoryPayload'
import { AGENT_PUBLISHER_QUEUE } from '@/platform/payload/jobRunners'

import type { LinkLanding } from '../domain/linkLanding'
import { OAUTH_CLIENTS } from '../domain/oauth/constants'
import { LINK_HOLD, PUBLISHER_HOLD } from '../domain/autoPublish'
import { LIVE_CHECK_LIMITS } from '../domain/liveCheck'
import { REVIEWED } from '../domain/review.fixtures'
import { registerClient, signIn } from '../testing/oauthFlow'
import {
  bootPublishRule,
  type PublishRuleHarness,
  RUN_ID,
  SUGGESTER,
} from '../testing/publishRuleHarness'
import { PUBLISHER_TASK } from './publisher'

/** The link check's answers, per address; every other address lands. Set by each test. */
const network = vi.hoisted(() => ({
  asked: [] as string[][],
  verdicts: new Map<string, Partial<LinkLanding>>(),
}))

// A published item refreshes the site's pages, which needs Next.js; here it only records the call
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))
// A small library of two pictures, in place of the real one
vi.mock('./tools/pictureLibraryDir', async () => {
  const path = await import('node:path')
  const dir = path.join(process.cwd(), 'src', 'modules', 'agents', 'testing', 'pictures')
  return { libraryDir: () => dir }
})
// The safe link check stubbed at its port: no test reaches the network
vi.mock('../data/links/linkCheck', () => ({
  nodeLinkCheck: () => ({
    async check(urls: readonly string[]) {
      network.asked.push([...urls])
      return urls.map((url) => ({ url, verdict: 'lands', ...network.verdicts.get(url) }))
    },
  }),
}))

/**
 * The publisher's job end to end (#1976), on Payload booted with the real config on in-memory
 * SQLite: the agent `claude` files a draft with its suggest-only key and puts a library picture on
 * it, a separate reviewer records a routine review through its own connection, and the job, queued
 * on its own queue and run as Payload's runner runs it, publishes the draft with one line naming the
 * review, or keeps it a draft, with the reason on the item and on the review. The Admin switch is the
 * off switch. Once the item has been live a few minutes, the same job checks it live and takes it
 * back when a link no longer lands (#1977). Each rule on its own: `application/publisher/*.test.ts`.
 */

let h: PublishRuleHarness
let reviewer: Account
let reviewerToken: string
let reviewerClient: number

type Doc = Record<string, unknown> & { meta?: { image?: unknown } }

beforeAll(async () => {
  h = await bootPublishRule()
  reviewer = await createAccount(h.payload, 'agent', 'reviewer')
  const clientId = await registerClient(h.payload, h.admin, reviewer, {
    name: 'Reviewer',
    scopes: ['read', 'review'],
  })
  reviewerToken = (await signIn(h.payload, h.admin, clientId, 'read review')).body.access_token
  const { docs } = await h.payload.find({
    collection: OAUTH_CLIENTS,
    where: { clientId: { equals: clientId } },
    overrideAccess: true,
  })
  reviewerClient = Number(docs[0]?.id)
}, 60_000)

beforeEach(async () => {
  network.asked.length = 0
  network.verdicts.clear()
  await h.setSwitch(true)
  await setReviewerClient(true)
})

const setReviewerClient = (enabled: boolean) =>
  h.payload.update({
    collection: OAUTH_CLIENTS,
    id: reviewerClient,
    data: { enabled },
    user: h.admin,
    overrideAccess: false,
  })

const json = async (name: string, args: Record<string, unknown>, credential: string) => {
  const result = await h.mcp.tool(name, args, credential)
  if (result.isError) throw new Error(`The call failed: ${result.text}`)
  return JSON.parse(result.text) as Record<string, unknown>
}

/** A draft `claude` filed and gave a library cover, with a routine review of it as it stands; its ids. */
async function reviewedDraft() {
  const args = h.item()
  const filed = await h.answerOf(args, SUGGESTER)
  const item = { collection: 'posts', id: filed.id, title: String(args.title) }
  await json('setDraftPictures', { ...item, pictures: ['cover-a'] }, SUGGESTER)
  const queue = (await json('findReviewQueue', { limit: 50 }, reviewerToken)) as {
    items: Array<{ id: number; version: string }>
  }
  const version = queue.items.find((each) => each.id === filed.id)?.version
  const kept = await json('recordReview', { ...item, version, judgment: REVIEWED }, reviewerToken)
  return { id: filed.id, review: Number(kept.id), sourceUrl: String(args.sourceUrl) }
}

/** Queues one pass on the publisher's queue, as its schedule does, and runs it, as its runner would. */
async function runPass() {
  const job = await h.payload.jobs.queue({
    task: PUBLISHER_TASK,
    input: {},
    queue: AGENT_PUBLISHER_QUEUE,
  })
  await h.payload.jobs.run({ queue: AGENT_PUBLISHER_QUEUE })
  // A job that completed is deleted; one that failed stays, with its error
  const left = await h.payload.count({
    collection: 'payload-jobs',
    where: { id: { equals: job.id } },
    overrideAccess: true,
  })
  expect(left.totalDocs).toBe(0)
}

const reviewOf = (id: number) =>
  h.payload.findByID({ collection: 'agent-reviews', id, depth: 0, overrideAccess: true })
const stored = async (id: number) => (await h.stored('posts', id)) as unknown as Doc

describe('the publisher’s job', () => {
  it('publishes a reviewed draft, approved, with one line naming its review', async () => {
    const draft = await reviewedDraft()
    await runPass()
    const doc = await stored(draft.id)
    expect(await h.isPublished('posts', draft.id)).toBe(true)
    expect(doc).toMatchObject({ moderationStatus: 'approved' })
    expect(String(doc.publishDecision).split('\n').at(-1)).toMatch(
      new RegExp(
        `^Published by the site's publisher after a separate review \\(review ${draft.review}, reviewer account ${reviewer.id}, .*\\)\\.$`,
      ),
    )
    expect(await reviewOf(draft.review)).toMatchObject({ status: 'published' })
    expect(network.asked).toContainEqual([draft.sourceUrl])
  })

  it('leaves the review pending while the Admin switch is off, then publishes once it is on', async () => {
    const draft = await reviewedDraft()
    await h.setSwitch(false)
    await runPass()
    expect(await reviewOf(draft.review)).toMatchObject({ status: 'pending' })
    expect(await h.isPublished('posts', draft.id)).toBe(false)
    expect(network.asked).toEqual([])

    await h.setSwitch(true)
    await runPass()
    expect(await h.isPublished('posts', draft.id)).toBe(true)
  })

  it('keeps the draft once the reviewer’s client is switched off, with the reason on it', async () => {
    const draft = await reviewedDraft()
    await setReviewerClient(false)
    await runPass()
    expect(await h.isPublished('posts', draft.id)).toBe(false)
    const review = await reviewOf(draft.review)
    expect(review).toMatchObject({ status: 'held' })
    expect(JSON.stringify(review)).toContain(PUBLISHER_HOLD.reviewer)
    expect(
      String((await stored(draft.id)).publishDecision)
        .split('\n')
        .at(-1),
    ).toMatch(
      new RegExp(
        `^Kept as a draft by the site's publisher \\(review ${draft.review}, .*\\): ${PUBLISHER_HOLD.reviewer}\\.$`,
      ),
    )
  })

  it('keeps the draft when its source link is broken now, and leaves it pending on a timeout', async () => {
    const broken = await reviewedDraft()
    network.verdicts.set(broken.sourceUrl, { verdict: 'broken', status: 404 })
    await runPass()
    expect(await reviewOf(broken.review)).toMatchObject({ status: 'held' })
    expect(await h.isPublished('posts', broken.id)).toBe(false)

    const slow = await reviewedDraft()
    network.verdicts.set(slow.sourceUrl, { verdict: 'unreachable', error: 'timeout' })
    await runPass()
    expect(await reviewOf(slow.review)).toMatchObject({ status: 'pending', attempts: 1 })
    expect(await h.isPublished('posts', slow.id)).toBe(false)
  })
})

/** Moves a review's publish back past the live check's wait, as if it had been live a while. */
const liveAWhile = (review: number) =>
  h.payload.update({
    collection: 'agent-reviews',
    id: review,
    data: {
      decidedAt: new Date(Date.now() - LIVE_CHECK_LIMITS.afterMs - 60_000).toISOString(),
    },
    overrideAccess: true,
  })

describe('the publisher’s live check (#1977)', () => {
  it('checks a published item once it has been live a while, and leaves it live when its links land', async () => {
    const draft = await reviewedDraft()
    await runPass()
    await liveAWhile(draft.review)
    network.asked.length = 0
    await runPass()
    expect(await reviewOf(draft.review)).toMatchObject({ status: 'published', liveCheck: 'lands' })
    expect(await h.isPublished('posts', draft.id)).toBe(true)
    // Its own page on the site, then its links
    expect(network.asked.flat()).toContain(draft.sourceUrl)
    expect(network.asked.flat().some((url) => url.includes('/posts/'))).toBe(true)

    network.asked.length = 0
    await runPass()
    expect(network.asked).toEqual([])
  })

  it('takes a published item back to a draft when a link no longer lands, with the reason', async () => {
    const draft = await reviewedDraft()
    await runPass()
    expect(await h.isPublished('posts', draft.id)).toBe(true)
    await liveAWhile(draft.review)
    network.verdicts.set(draft.sourceUrl, { verdict: 'broken', status: 404 })
    await runPass()
    expect(await h.isPublished('posts', draft.id)).toBe(false)
    const review = await reviewOf(draft.review)
    expect(review).toMatchObject({ status: 'published', liveCheck: 'taken-back' })
    expect(review.reasons).toEqual([LINK_HOLD.broken])
    const doc = await stored(draft.id)
    expect(doc).toMatchObject({ moderationStatus: 'suggested' })
    expect(String(doc.publishDecision).split('\n').at(-1)).toMatch(
      new RegExp(
        `^Taken back by the site's publisher after its live check \\(review ${draft.review}, .*\\): ${LINK_HOLD.broken}\\.$`,
      ),
    )
  })

  it('still takes back with the Admin switch off, and publishes nothing then', async () => {
    const live = await reviewedDraft()
    await runPass()
    const waiting = await reviewedDraft()
    await h.setSwitch(false)
    await liveAWhile(live.review)
    network.verdicts.set(live.sourceUrl, { verdict: 'broken', status: 404 })
    await runPass()
    expect(await h.isPublished('posts', live.id)).toBe(false)
    expect(await h.isPublished('posts', waiting.id)).toBe(false)
    expect(await reviewOf(waiting.review)).toMatchObject({ status: 'pending' })
  })
})

describe('what the scout reads of the publisher’s decisions (#1977)', () => {
  it('lists on its own run each item published, with its live address, and each held, with why', async () => {
    const live = await reviewedDraft()
    await runPass()
    const held = await reviewedDraft()
    await setReviewerClient(false)
    await runPass()
    const read = await h.mcp.tool(
      'findAgentRuns',
      { where: JSON.stringify({ runId: { equals: RUN_ID } }) },
      SUGGESTER,
    )
    const decisions = (JSON.parse(read.text.slice(read.text.indexOf('{'))) as Doc)
      .publisherDecisions as Doc[]
    expect(decisions.find((each) => each.id === live.id)).toMatchObject({
      outcome: 'published',
      address: expect.stringMatching(/\/posts\/[a-z0-9-]+$/),
    })
    expect(decisions.find((each) => each.id === held.id)).toMatchObject({
      outcome: 'held',
      address: null,
      reasons: [PUBLISHER_HOLD.reviewer],
    })
    const run = await h.payload.find({
      collection: 'agent-runs',
      user: h.admin,
      overrideAccess: false,
    })
    expect(run.docs[0]?.publisherDecisions).toBeNull()
  })
})
