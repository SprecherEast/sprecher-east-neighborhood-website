import { createLocalReq, type Payload } from 'payload'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { toItemId, toStoredId } from '@/platform/payload/storedId'
import { bootPayload, createAccount } from '@/platform/payload/testing/inMemoryPayload'

import { REVIEWED } from '../../domain/review.fixtures'
import { readReviewJudgment, type ReviewJudgment } from '../../domain/review'
import { describeLiveCheckContract } from '../../testing/liveCheckLogContract'
import { describeReviewLogContract, type ReviewLogFixture } from '../../testing/reviewLogContract'

/**
 * The Payload review log, as `data/adapter.ts` binds it for a request, against the review log's
 * storage contract, on in-memory SQLite, then what only the Payload store can show: how its writes
 * land when Payload's own update would find a row and write it later, or the process stops between
 * two writes. Statuses are read past access, as the server reads them.
 */

let booted: Promise<ReviewLogFixture & { payload: Payload }> | undefined

/** Payload booted once for the file, with the two agents and the scout's run. */
const boot = () => (booted ??= setup())

async function setup() {
  const { payload } = await bootPayload()
  // Loaded after Payload boots: the config reads its environment when it is imported
  const { agentsAdapter } = await import('../adapter')
  await createAccount(payload, 'admin', 'ana')
  const scout = await createAccount(payload, 'agent', 'scout')
  const reviewer = await createAccount(payload, 'agent', 'reviewer')
  const runOf = (runId: string) =>
    payload.create({
      collection: 'agent-runs',
      data: {
        runId,
        agentName: 'Scout',
        pipelineVersion: 1,
        repoCommit: 'd'.repeat(40),
        status: 'succeeded',
        startedAt: '2026-12-14T08:00:00.000Z',
      },
      user: scout,
      overrideAccess: false,
    })
  const run = await runOf('scout-reviewed')
  const other = await runOf('scout-other')
  const req = await createLocalReq({ user: reviewer }, payload)
  /** A review as stored, read past access. */
  const stored = (id: string) =>
    payload.findByID({
      collection: 'agent-reviews',
      id: toStoredId(id) ?? 0,
      depth: 0,
      overrideAccess: true,
    })
  return {
    payload,
    reviews: agentsAdapter.reviewLogFor(req),
    decisions: agentsAdapter.reviewDecisionsFor(req),
    reviewer: toItemId(reviewer.id),
    filingRun: toItemId(run.id),
    otherRun: toItemId(other.id),
    items: ['7', '8'] as [string, string],
    statusOf: async (id: string) => {
      const doc = await stored(id)
      return { status: doc.status, decidedAt: doc.decidedAt ?? null }
    },
    reasonsOf: async (id: string) => (await stored(id)).reasons ?? [],
  }
}

describeReviewLogContract('the Payload store', boot)
describeLiveCheckContract('the Payload store', boot)

describe('the Payload store’s writes', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  let minute = Date.parse('2032-01-01T00:00:00.000Z')
  /** A review of item `9`, a minute after the last one. */
  const review = (f: ReviewLogFixture) => {
    minute += 60_000
    const at = new Date(minute).toISOString()
    return {
      collection: 'posts' as const,
      item: '9',
      title: 'Holiday trash pickup moves a day',
      version: `9@${at}`,
      judgment: readReviewJudgment(REVIEWED) as ReviewJudgment,
      reviewer: f.reviewer,
      filingRun: f.filingRun,
      at,
    }
  }

  it('supersedes and counts a try in one conditional write each, never Payload’s find-then-write update', async () => {
    const f = await boot()
    const first = await f.reviews.record(review(f))
    const update = vi.spyOn(f.payload, 'update')
    const updateOne = vi.spyOn(f.payload.db, 'updateOne')

    const second = await f.reviews.record(review(f))
    await f.decisions.retried(second)

    // Payload's update finds the pending rows, then writes each: a claim landing in between would
    // be overwritten as superseded
    expect(update).not.toHaveBeenCalled()
    expect(updateOne).not.toHaveBeenCalled()
    expect((await f.statusOf(first)).status).toBe('superseded')
  })

  it('marks a review changed when its live check counts a try (#1977)', async () => {
    const f = await boot()
    const id = await f.reviews.record(review(f))
    await f.decisions.decide(id, { status: 'published', reasons: [], at: new Date().toISOString() })
    const stored = () =>
      f.payload.findByID({ collection: 'agent-reviews', id: Number(id), overrideAccess: true })
    const before = (await stored()).updatedAt
    await new Promise((resolve) => setTimeout(resolve, 5))

    await f.decisions.liveCheckRetried(id)

    const after = await stored()
    expect(after.liveCheckTries).toBe(1)
    expect(Date.parse(after.updatedAt)).toBeGreaterThan(Date.parse(before))
  })

  it('never leaves a review held with no reasons when the process stops between its writes', async () => {
    const f = await boot()
    const id = await f.reviews.record(review(f))
    // The settle's first write lands, then the process stops: whichever write comes second fails
    const stop = () => Promise.reject(new Error('stopped'))
    vi.spyOn(f.payload, 'update').mockImplementationOnce(stop)
    const { run } = f.payload.db.drizzle
    let writes = 0
    vi.spyOn(f.payload.db.drizzle, 'run').mockImplementation(((query: never) =>
      (writes += 1) > 1 ? stop() : run.call(f.payload.db.drizzle, query)) as never)

    await expect(
      f.decisions.decide(id, { status: 'held', reasons: ['a reason'], at: new Date().toISOString() }),
    ).rejects.toThrow('stopped')

    expect(await f.statusOf(id)).toEqual({ status: 'pending', decidedAt: null })
  })
})
