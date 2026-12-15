import { createLocalReq } from 'payload'

import { toItemId, toStoredId } from '@/platform/payload/storedId'
import { bootPayload, createAccount } from '@/platform/payload/testing/inMemoryPayload'

import { recordRunLinksMigration } from '../../testing/runLinksMigration'
import { describeRunLogContract, REPORT } from '../../testing/runLogContract'

/**
 * The Payload run log, as `data/adapter.ts` binds it for a request an agent makes, against the run
 * log's storage contract, on in-memory SQLite. Runs are created as each agent creates its own; the
 * run with no owner, and the upkeep's runs and reports, are created past access with no one signed
 * in, each run's storing time and mark then set in the database, as the server alone sets them.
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

  const linksSince = '2000-01-01T00:00:00.000Z'
  await recordRunLinksMigration(payload, linksSince)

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
    linksSince,
    seedRun: async (runId, storedAt, mark) => {
      const { id } = await run(runId, null)
      await payload.db.updateOne({
        collection: 'agent-runs',
        id: toStoredId(id) as number,
        data: { createdAt: storedAt, ...(mark ?? {}) },
      })
      return { id, runId, storedAt, isKeeper: mark?.isKeeper === true }
    },
    seedReport: async (run, target) => {
      const { evidence: _evidence, flags: _flags, targetId: _targetId, ...report } = REPORT
      const doc = await payload.create({
        collection: 'agent-review-items',
        data: {
          ...report,
          run: toStoredId(run) as number,
          targetCollection: target?.kind ?? null,
          targetId: target ? toStoredId(target.item) : null,
        },
        overrideAccess: true,
      })
      return toItemId(doc.id)
    },
  }
})
