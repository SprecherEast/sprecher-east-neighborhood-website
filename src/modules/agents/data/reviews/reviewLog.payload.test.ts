import { createLocalReq } from 'payload'

import { toItemId, toStoredId } from '@/platform/payload/storedId'
import { bootPayload, createAccount } from '@/platform/payload/testing/inMemoryPayload'

import { describeReviewLogContract } from '../../testing/reviewLogContract'

/**
 * The Payload review log, as `data/adapter.ts` binds it for a request, against the review log's
 * storage contract, on in-memory SQLite. Statuses are read past access, as the server reads them.
 */
describeReviewLogContract('the Payload store', async () => {
  const { payload } = await bootPayload()
  // Loaded after Payload boots: the config reads its environment when it is imported
  const { agentsAdapter } = await import('../adapter')
  await createAccount(payload, 'admin', 'ana')
  const scout = await createAccount(payload, 'agent', 'scout')
  const reviewer = await createAccount(payload, 'agent', 'reviewer')
  const run = await payload.create({
    collection: 'agent-runs',
    data: {
      runId: 'scout-reviewed',
      agentName: 'Scout',
      pipelineVersion: 1,
      repoCommit: 'd'.repeat(40),
      status: 'succeeded',
      startedAt: '2026-12-14T08:00:00.000Z',
    },
    user: scout,
    overrideAccess: false,
  })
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
    reviews: agentsAdapter.reviewLogFor(req),
    decisions: agentsAdapter.reviewDecisionsFor(req),
    reviewer: toItemId(reviewer.id),
    filingRun: toItemId(run.id),
    items: ['7', '8'],
    statusOf: async (id) => {
      const doc = await stored(id)
      return { status: doc.status, decidedAt: doc.decidedAt ?? null }
    },
    reasonsOf: async (id) => (await stored(id)).reasons ?? [],
  }
})
