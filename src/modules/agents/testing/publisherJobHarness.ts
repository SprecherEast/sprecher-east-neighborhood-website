import { expect } from 'vitest'

import { getServerSideURL } from '@/platform/lib/getURL'
import { AGENT_PUBLISHER_QUEUE } from '@/platform/payload/jobRunners'
import { createAccount } from '@/platform/payload/testing/inMemoryPayload'

import { PUBLISHER_TASK } from '../cms/publisher'
import { LIVE_CHECK_LIMITS } from '../domain/liveCheck'
import { OAUTH_CLIENTS } from '../domain/oauth/constants'
import { REVIEWED } from '../domain/review.fixtures'
import { registerClient, signIn } from './oauthFlow'
import { bootPublishRule, SUGGESTER } from './publishRuleHarness'

/*
 * The publisher's job on Payload (#1976, #1977), booted with the real config on in-memory SQLite:
 * the agent `claude` files drafts with its suggest-only key and puts a library picture on each, a
 * separate reviewer records a routine review through its own connection, and the job runs as
 * Payload's runner runs it. A test file mocks the link check at its port, so no test reaches the
 * network, and uses the helpers here.
 */

export type Collection = 'posts' | 'events'
export type Doc = Record<string, unknown> & { meta?: { image?: unknown } }

/** What filing an event adds to a post's arguments: its start, well past the lead time. */
const AN_EVENT = { collection: 'events', startsAt: '2027-06-05T18:00:00-05:00' }

export type PublisherJobHarness = Awaited<ReturnType<typeof bootPublisherJob>>

export async function bootPublisherJob() {
  const h = await bootPublishRule()
  const reviewer = await createAccount(h.payload, 'agent', 'reviewer')
  const clientId = await registerClient(h.payload, h.admin, reviewer, {
    name: 'Reviewer',
    scopes: ['read', 'review'],
  })
  const reviewerToken = (await signIn(h.payload, h.admin, clientId, 'read review')).body
    .access_token
  const { docs } = await h.payload.find({
    collection: OAUTH_CLIENTS,
    where: { clientId: { equals: clientId } },
    overrideAccess: true,
  })
  const reviewerClient = Number(docs[0]?.id)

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

  /**
   * A draft `claude` filed in `collection` and gave a library cover, with a routine review of it as
   * it stands; its ids.
   */
  async function reviewedDraft(collection: Collection = 'posts') {
    const args = h.item(collection === 'events' ? AN_EVENT : {})
    const filed = await h.answerOf(args, SUGGESTER)
    const item = { collection, id: filed.id, title: String(args.title) }
    await json('setDraftPictures', { ...item, pictures: ['cover-a'] }, SUGGESTER)
    const queue = (await json('findReviewQueue', { limit: 50 }, reviewerToken)) as {
      items: Array<{ id: number; collection: string; version: string }>
    }
    const version = queue.items.find(
      (each) => each.id === filed.id && each.collection === collection,
    )?.version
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
  const stored = async (id: number, collection: Collection = 'posts') =>
    (await h.stored(collection, id)) as unknown as Doc

  /** The address the site serves an item at, on its public origin, as a neighbor opens it. */
  const liveAddress = async (id: number, collection: Collection = 'posts') =>
    `${getServerSideURL()}/${collection}/${String((await stored(id, collection)).slug)}`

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

  return {
    h,
    reviewer,
    setReviewerClient,
    json,
    reviewedDraft,
    runPass,
    reviewOf,
    stored,
    liveAddress,
    liveAWhile,
  }
}
