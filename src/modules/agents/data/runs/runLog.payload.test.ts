import { createLocalReq } from 'payload'

import { toItemId, toStoredId } from '@/platform/payload/storedId'
import { bootPayload, createAccount } from '@/platform/payload/testing/inMemoryPayload'

import { describeRunLogContract } from '../../testing/runLogContract'

/**
 * The Payload run log, as `data/adapter.ts` binds it for a request an agent makes, against the run
 * log's storage contract, on in-memory SQLite. Runs are created as each agent creates its own; the
 * run with no owner is created past access with no one signed in.
 */

const RUN = {
  agentName: 'Scout',
  pipelineVersion: 1,
  repoCommit: 'b'.repeat(40),
  status: 'succeeded' as const,
  startedAt: '2026-12-01T22:00:00.000Z',
}

describeRunLogContract('the Payload store', async () => {
  const { payload } = await bootPayload()
  // Loaded after Payload boots: the config reads its environment when it is imported
  const { agentsAdapter } = await import('../adapter')
  const scout = await createAccount(payload, 'agent', 'scout')
  const other = await createAccount(payload, 'agent', 'other')

  const run = async (runId: string, user: typeof scout | null) => {
    const doc = await payload.create({
      collection: 'agent-runs',
      data: { ...RUN, runId },
      ...(user ? { user, overrideAccess: false } : { overrideAccess: true }),
    })
    return { id: toItemId(doc.id), runId }
  }

  return {
    runLog: agentsAdapter.runLogFor(await createLocalReq({ user: scout }, payload)),
    agentId: toItemId(scout.id),
    otherAgentId: toItemId(other.id),
    runs: {
      own: await run('scout-own', scout),
      others: await run('scout-others', other),
      ownerless: await run('scout-ownerless', null),
    },
    reportsOn: async (id) => {
      const { docs } = await payload.find({
        collection: 'agent-review-items',
        where: { run: { equals: toStoredId(id) } },
        overrideAccess: true,
      })
      return docs.map((doc) => doc.summary)
    },
  }
})
