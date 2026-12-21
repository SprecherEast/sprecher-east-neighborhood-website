import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { LINK_HOLD, PUBLISHER_HOLD } from '../domain/autoPublish'
import type { LinkLanding } from '../domain/linkLanding'
import { RUN_ID, SUGGESTER } from '../testing/publishRuleHarness'
import {
  bootPublisherJob,
  type Doc,
  type PublisherJobHarness,
} from '../testing/publisherJobHarness'

/** The link check's answers, per address; every other address lands. Set by each test. */
const network = vi.hoisted(() => ({
  asked: [] as string[][],
  verdicts: new Map<string, Partial<LinkLanding>>(),
}))

// A published item refreshes the site's pages, which needs Next.js; here it only records the call
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))
// A small library of two pictures, in place of the real one
vi.mock('../data/pictures/libraryDir', async () => {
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
 * The publisher's live check and the scout's report end to end (#1977), on Payload booted with the
 * real config: once an item the job put live has been up a few minutes, the same job asks its own
 * page on the site and its links, leaves it live when they land and takes it back when one no
 * longer does; and `findAgentRuns`, with the scout's suggest-only key, lists what the publisher
 * decided of the run's items. Each rule on its own: `application/publisher/*.test.ts`.
 */

let job: PublisherJobHarness
let h: PublisherJobHarness['h']

beforeAll(async () => {
  job = await bootPublisherJob()
  h = job.h
}, 60_000)

beforeEach(async () => {
  network.asked.length = 0
  network.verdicts.clear()
  await h.setSwitch(true)
  await job.setReviewerClient(true)
})

describe('the publisher’s live check (#1977)', () => {
  it('checks a published item once it has been live a while, and leaves it live when its links land', async () => {
    const draft = await job.reviewedDraft()
    await job.runPass()
    await job.liveAWhile(draft.review)
    network.asked.length = 0
    await job.runPass()
    expect(await job.reviewOf(draft.review)).toMatchObject({
      status: 'published',
      liveCheck: 'lands',
    })
    expect(await h.isPublished('posts', draft.id)).toBe(true)
    // Its own page on the site, then its links
    expect(network.asked).toEqual([[await job.liveAddress(draft.id)], [draft.sourceUrl]])

    network.asked.length = 0
    await job.runPass()
    expect(network.asked).toEqual([])
  })

  it('checks a published event at its own page under events, and leaves it live', async () => {
    const draft = await job.reviewedDraft('events')
    await job.runPass()
    expect(await h.isPublished('events', draft.id)).toBe(true)
    await job.liveAWhile(draft.review)
    network.asked.length = 0
    await job.runPass()
    expect(network.asked[0]).toEqual([await job.liveAddress(draft.id, 'events')])
    expect(await job.reviewOf(draft.review)).toMatchObject({
      status: 'published',
      liveCheck: 'lands',
    })
    expect(await h.isPublished('events', draft.id)).toBe(true)
  })

  it('takes a published item back to a draft when a link no longer lands, with the reason', async () => {
    const draft = await job.reviewedDraft()
    await job.runPass()
    expect(await h.isPublished('posts', draft.id)).toBe(true)
    await job.liveAWhile(draft.review)
    network.verdicts.set(draft.sourceUrl, { verdict: 'broken', status: 404 })
    await job.runPass()
    expect(await h.isPublished('posts', draft.id)).toBe(false)
    const review = await job.reviewOf(draft.review)
    expect(review).toMatchObject({ status: 'published', liveCheck: 'taken-back' })
    expect(review.reasons).toEqual([LINK_HOLD.broken])
    const doc = await job.stored(draft.id)
    expect(doc).toMatchObject({ moderationStatus: 'suggested' })
    expect(String(doc.publishDecision).split('\n').at(-1)).toMatch(
      new RegExp(
        `^Taken back by the site's publisher after its live check \\(review ${draft.review}, .*\\): ${LINK_HOLD.broken}\\.$`,
      ),
    )
  })

  it('still takes back with the Admin switch off, and publishes nothing then', async () => {
    const live = await job.reviewedDraft()
    await job.runPass()
    const waiting = await job.reviewedDraft()
    await h.setSwitch(false)
    await job.liveAWhile(live.review)
    network.verdicts.set(live.sourceUrl, { verdict: 'broken', status: 404 })
    await job.runPass()
    expect(await h.isPublished('posts', live.id)).toBe(false)
    expect(await h.isPublished('posts', waiting.id)).toBe(false)
    expect(await job.reviewOf(waiting.review)).toMatchObject({ status: 'pending' })
  })
})

/**
 * Starts a new day for the daily limit: every review published so far moves back a day and a half,
 * its live check recorded, so the earlier cases' publishes neither count nor come due.
 */
async function newDay() {
  const { docs } = await h.payload.find({
    collection: 'agent-reviews',
    where: { status: { equals: 'published' } },
    pagination: false,
    depth: 0,
    overrideAccess: true,
  })
  const dayAndAHalfAgo = new Date(Date.now() - 36 * 3600_000).toISOString()
  for (const doc of docs) {
    await h.payload.update({
      collection: 'agent-reviews',
      id: doc.id,
      data: { decidedAt: dayAndAHalfAgo, liveCheck: doc.liveCheck ?? 'skipped' },
      overrideAccess: true,
    })
  }
}

/** The runs `runId` names, as the scout's suggest-only key reads them. */
async function runsOf(runId: string) {
  const read = await h.mcp.tool(
    'findAgentRuns',
    { where: JSON.stringify({ runId: { equals: runId } }) },
    SUGGESTER,
  )
  return read.text
    .split('\n')
    .filter((line) => line.startsWith('{'))
    .map((line) => JSON.parse(line) as Doc)
}

/** What the publisher decided of the items of the scout's run, as the scout reads it. */
const decisionsOf = async (runId = RUN_ID) =>
  ((await runsOf(runId))[0]?.publisherDecisions ?? null) as Doc[] | null

describe('what the scout reads of the publisher’s decisions (#1977)', () => {
  it('lists an item its live check took back, with the reason and no address', async () => {
    const draft = await job.reviewedDraft()
    await job.runPass()
    await job.liveAWhile(draft.review)
    network.verdicts.set(draft.sourceUrl, { verdict: 'broken', status: 404 })
    await job.runPass()
    expect((await decisionsOf())?.find((each) => each.id === draft.id)).toMatchObject({
      outcome: 'taken-back',
      collection: 'posts',
      address: null,
      reasons: [LINK_HOLD.broken],
    })
  })

  it('stores nothing an agent sends as the field, on a create or an update', async () => {
    const forged = [{ outcome: 'published', id: 1, address: 'https://elsewhere.example' }]
    const run = {
      runId: 'connector-forged',
      agentName: 'Claude',
      pipelineVersion: 1,
      repoCommit: 'b'.repeat(40),
      status: 'running',
      startedAt: '2026-12-01T12:00:00.000Z',
    }
    const create = await h.mcp.tool(
      'createAgentRuns',
      { ...run, publisherDecisions: forged },
      SUGGESTER,
    )
    expect(create.isError, create.text).toBe(false)
    const [created] = await runsOf(run.runId)
    expect(created).toMatchObject({ runId: run.runId, publisherDecisions: [] })
    const update = await h.mcp.tool(
      'updateAgentRuns',
      { id: created?.id, publisherDecisions: forged, status: 'succeeded' },
      SUGGESTER,
    )
    expect(update.isError, update.text).toBe(false)
    const [updated] = await runsOf(run.runId)
    expect(updated).toMatchObject({ status: 'succeeded', publisherDecisions: [] })
  })

  it('lists on its own run each item published, an event too, with its live address, and each held, with why', async () => {
    await newDay()
    const live = await job.reviewedDraft()
    const event = await job.reviewedDraft('events')
    await job.runPass()
    const held = await job.reviewedDraft()
    await job.setReviewerClient(false)
    await job.runPass()
    const decisions = (await decisionsOf()) ?? []
    expect(decisions.find((each) => each.id === live.id)).toMatchObject({
      outcome: 'published',
      address: await job.liveAddress(live.id),
    })
    expect(
      decisions.find((each) => each.id === event.id && each.collection === 'events'),
    ).toMatchObject({ outcome: 'published', address: await job.liveAddress(event.id, 'events') })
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
