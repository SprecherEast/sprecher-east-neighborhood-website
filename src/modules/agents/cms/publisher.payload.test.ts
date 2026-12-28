import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type { LinkLanding } from '../domain/linkLanding'
import { PUBLISHER_HOLD } from '../domain/autoPublish'
import { bootPublisherJob, type PublisherJobHarness } from '../testing/publisherJobHarness'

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
 * The publisher's job end to end (#1976), on Payload booted with the real config on in-memory
 * SQLite: the agent `claude` files a draft with its suggest-only key and puts a library picture on
 * it, a separate reviewer records a routine review through its own connection, and the job, queued
 * on its own queue and run as Payload's runner runs it, publishes the draft with one line naming the
 * review, or keeps it a draft, with the reason on the item and on the review. The Admin switch is the
 * off switch. Its live check and the scout's report: `publisherLiveCheck.payload.test.ts`. Each
 * rule on its own: `application/publisher/*.test.ts`.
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

describe('the publisher’s job', () => {
  it('publishes a reviewed draft, approved, with one line naming its review', async () => {
    const draft = await job.reviewedDraft()
    await job.runPass()
    const doc = await job.stored(draft.id)
    expect(await h.isPublished('posts', draft.id)).toBe(true)
    expect(doc).toMatchObject({ moderationStatus: 'approved' })
    expect(String(doc.publishDecision).split('\n').at(-1)).toMatch(
      new RegExp(
        `^Published by the site's publisher after a separate review \\(review ${draft.review}, reviewer account ${job.reviewer.id}, .*\\)\\.$`,
      ),
    )
    expect(await job.reviewOf(draft.review)).toMatchObject({ status: 'published' })
    expect(network.asked).toContainEqual([draft.sourceUrl])
  })

  it('leaves the review pending while the Admin switch is off, then publishes once it is on', async () => {
    const draft = await job.reviewedDraft()
    await h.setSwitch(false)
    await job.runPass()
    expect(await job.reviewOf(draft.review)).toMatchObject({ status: 'pending' })
    expect(await h.isPublished('posts', draft.id)).toBe(false)
    expect(network.asked).toEqual([])

    await h.setSwitch(true)
    await job.runPass()
    expect(await h.isPublished('posts', draft.id)).toBe(true)
  })

  it('keeps the draft once the reviewer’s client is switched off, with the reason on it', async () => {
    const draft = await job.reviewedDraft()
    await job.setReviewerClient(false)
    await job.runPass()
    expect(await h.isPublished('posts', draft.id)).toBe(false)
    const review = await job.reviewOf(draft.review)
    expect(review).toMatchObject({ status: 'held' })
    expect(JSON.stringify(review)).toContain(PUBLISHER_HOLD.reviewer)
    expect(
      String((await job.stored(draft.id)).publishDecision)
        .split('\n')
        .at(-1),
    ).toMatch(
      new RegExp(
        `^Kept as a draft by the site's publisher \\(review ${draft.review}, .*\\): ${PUBLISHER_HOLD.reviewer}\\.$`,
      ),
    )
  })

  it('keeps the draft once the reviewer’s account is no longer an agent, with the reason on it', async () => {
    const draft = await job.reviewedDraft()
    const setRole = (role: 'agent' | 'guest') =>
      h.payload.db.updateOne({ collection: 'users', id: job.reviewer.id, data: { role } })
    await setRole('guest')
    try {
      await job.runPass()
    } finally {
      await setRole('agent')
    }
    expect(await h.isPublished('posts', draft.id)).toBe(false)
    const review = await job.reviewOf(draft.review)
    expect(review).toMatchObject({ status: 'held' })
    expect(JSON.stringify(review)).toContain(PUBLISHER_HOLD.reviewer)
  })

  it('keeps the draft when its source link is broken now, and leaves it pending on a timeout', async () => {
    const broken = await job.reviewedDraft()
    network.verdicts.set(broken.sourceUrl, { verdict: 'broken', status: 404 })
    await job.runPass()
    expect(await job.reviewOf(broken.review)).toMatchObject({ status: 'held' })
    expect(await h.isPublished('posts', broken.id)).toBe(false)

    const slow = await job.reviewedDraft()
    network.verdicts.set(slow.sourceUrl, { verdict: 'unreachable', error: 'timeout' })
    await job.runPass()
    expect(await job.reviewOf(slow.review)).toMatchObject({ status: 'pending', attempts: 1 })
    expect(await h.isPublished('posts', slow.id)).toBe(false)
  })
})
