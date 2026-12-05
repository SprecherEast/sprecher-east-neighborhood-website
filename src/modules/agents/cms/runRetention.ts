import type { PayloadRequest, TaskConfig, Where } from 'payload'

import { RETENTION_SCHEDULE, withoutPersonalData } from '@/platform/payload/retentionJobs'

import {
  runCutoff,
  runsBehindPublished,
  type RunOutcome,
  type StoredRun,
  toExpiredRunIds,
} from '../domain/runRetention'
import { AGENT_REVIEW_ITEMS, AGENT_RUNS } from './agentRuns'

// The adapter for the run log's retention rule (#1698, `domain/runRetention.ts`): it reads the
// facts from Payload and maps them to the rule's own shapes. The task runs as nobody, so every
// query here bypasses access on purpose, and reads only ids, run ids, dates and statuses.

/** The collections an agent's suggestions and reports point at. */
const ITEM_COLLECTIONS = ['events', 'posts'] as const
type ItemCollection = (typeof ITEM_COLLECTIONS)[number]

const PUBLISHED: Where = { _status: { equals: 'published' } }

/** A relationship's id, read at depth 0 or populated. */
const idOf = (value: number | { id: number } | null | undefined): number | null =>
  typeof value === 'number' ? value : (value?.id ?? null)

/** The runs stored before the cutoff: the only ones the rule could delete. */
async function findOldRuns(req: PayloadRequest, now: number): Promise<StoredRun[]> {
  const { docs } = await req.payload.find({
    collection: AGENT_RUNS,
    where: { createdAt: { less_than: runCutoff(now) } },
    select: { runId: true, createdAt: true },
    pagination: false,
    depth: 0,
    overrideAccess: true,
    req,
  })
  return docs.map((doc) => ({ id: doc.id, runId: doc.runId, storedAt: doc.createdAt }))
}

/** The suggestions these runs made that are published now, by the run id each one records. */
async function publishedSuggestions(
  req: PayloadRequest,
  runIds: readonly string[],
): Promise<RunOutcome[]> {
  const found = await Promise.all(
    ITEM_COLLECTIONS.map((collection) =>
      req.payload.find({
        collection,
        where: { and: [{ agentRunId: { in: runIds } }, PUBLISHED] },
        select: { agentRunId: true },
        pagination: false,
        depth: 0,
        overrideAccess: true,
        req,
      }),
    ),
  )
  return found.flatMap(({ docs }) =>
    docs.flatMap((doc) => (doc.agentRunId ? [{ runId: doc.agentRunId, published: true }] : [])),
  )
}

/** The existing items these runs' reports pointed at, and whether each is published now. */
async function reportedItems(req: PayloadRequest, runs: readonly StoredRun[]) {
  const { docs } = await req.payload.find({
    collection: AGENT_REVIEW_ITEMS,
    where: {
      and: [{ run: { in: runs.map((run) => run.id) } }, { targetId: { exists: true } }],
    },
    select: { run: true, targetCollection: true, targetId: true },
    pagination: false,
    depth: 0,
    overrideAccess: true,
    req,
  })
  const runIdOf = new Map(runs.map((run) => [run.id, run.runId]))
  const targets = docs.flatMap((doc) => {
    const runId = runIdOf.get(idOf(doc.run) ?? -1)
    const collection = doc.targetCollection as ItemCollection | null | undefined
    return runId && collection && doc.targetId ? [{ runId, collection, id: doc.targetId }] : []
  })
  const published = new Set<string>()
  for (const collection of ITEM_COLLECTIONS) {
    const ids = targets.filter((t) => t.collection === collection).map((t) => t.id)
    if (ids.length === 0) continue
    const { docs: live } = await req.payload.find({
      collection,
      where: { and: [{ id: { in: ids } }, PUBLISHED] },
      select: {},
      pagination: false,
      depth: 0,
      overrideAccess: true,
      req,
    })
    for (const { id } of live) published.add(`${collection}:${id}`)
  }
  return targets.map(({ runId, collection, id }) => ({
    runId,
    published: published.has(`${collection}:${id}`),
  }))
}

/** What each of these runs led to, as it stands right now. */
async function outcomesOf(req: PayloadRequest, runs: readonly StoredRun[]): Promise<RunOutcome[]> {
  const [suggested, reported] = await Promise.all([
    publishedSuggestions(
      req,
      runs.map((run) => run.runId),
    ),
    reportedItems(req, runs),
  ])
  return [...suggested, ...reported]
}

/**
 * Applies the owner's retention rule to the run log (#1698), and says how many runs went. The
 * rule is checked once to choose the runs, and again just before they are deleted, so an item
 * published in between keeps its run; the delete itself checks the age again. A run's review
 * items go with it: they belong to the run, and an item can't be stored without one.
 */
export async function deleteExpiredRuns(req: PayloadRequest, now = Date.now()): Promise<number> {
  const old = await findOldRuns(req, now)
  if (old.length === 0) return 0
  const chosen = new Set(toExpiredRunIds(old, await outcomesOf(req, old), now))
  if (chosen.size === 0) return 0
  // Checked again at delete time: what was published since the first check keeps its run
  const candidates = old.filter((run) => chosen.has(run.id))
  const keptNow = runsBehindPublished(await outcomesOf(req, candidates))
  const expired = candidates.filter((run) => !keptNow.has(run.runId))
  if (expired.length === 0) return 0
  const ids = expired.map((run) => run.id)
  const stillOld: Where = {
    and: [{ id: { in: ids } }, { createdAt: { less_than: runCutoff(now) } }],
  }
  await req.payload.delete({
    collection: AGENT_REVIEW_ITEMS,
    where: { run: { in: ids } },
    overrideAccess: true,
    req,
  })
  const { docs } = await req.payload.delete({
    collection: AGENT_RUNS,
    where: stillOld,
    overrideAccess: true,
    req,
  })
  return docs.length
}

/** The task's slug in Payload's jobs queue. */
export const RUN_RETENTION_TASK = 'deleteExpiredAgentRuns'

/** The hourly retention task for the run log. It logs a count only. */
export const runRetentionTask: TaskConfig<{ input: object; output: { deleted: number } }> = {
  slug: RUN_RETENTION_TASK,
  label: 'Delete AI agent runs older than 90 days',
  schedule: RETENTION_SCHEDULE,
  handler: async ({ req }) => {
    const deleted = await withoutPersonalData(RUN_RETENTION_TASK, () => deleteExpiredRuns(req))
    req.payload.logger.info(`Retention: deleted ${deleted} AI agent runs`)
    return { output: { deleted } }
  },
}
