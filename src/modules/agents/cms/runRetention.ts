import type { PayloadRequest, TaskConfig, Where } from 'payload'

import { RETENTION_SCHEDULE, withoutPersonalData } from '@/platform/payload/retentionJobs'

import {
  runCutoff,
  runsBehindPublished,
  type StoredRun,
  toExpiredRunIds,
} from '../domain/runRetention'
import { AGENT_REVIEW_ITEMS, AGENT_RUNS } from './agentRuns'
import { refreshEveryKeeper } from './keepers'
import { outcomesOf, toStoredRun } from './runOutcomes'
import type { PublishedReach } from './tools/suggestionStores'

// The adapter for the run log's retention rule (#1698, `domain/runRetention.ts`): it reads the
// facts (`runOutcomes.ts`: its own runs from Payload, what is published through the areas'
// suggestion contracts, #1874) and applies the rule. The task runs as nobody, so every query
// bypasses access on purpose.

/** The migration that started recording what runs lead to (#1698). */
export const RUN_LINKS_MIGRATION = '20261205_034752_run_reports'

/**
 * When this site started recording what runs lead to: when the run reports migration ran here,
 * as Payload recorded it, not when its file was written. Null when that can't be read, and then
 * the rule deletes nothing.
 */
export async function linksRecordedSince(req: PayloadRequest): Promise<string | null> {
  try {
    const { docs } = await req.payload.find({
      collection: 'payload-migrations',
      where: { name: { equals: RUN_LINKS_MIGRATION } },
      sort: 'createdAt',
      limit: 1,
      depth: 0,
      overrideAccess: true,
      req,
    })
    return docs[0]?.createdAt ?? null
  } catch (error) {
    req.payload.logger.warn({ err: error }, 'Run log retention: migration record not read')
    return null
  }
}

/** The runs stored before the cutoff: the only ones the rule could delete. */
async function findOldRuns(req: PayloadRequest, now: number): Promise<StoredRun[]> {
  const { docs } = await req.payload.find({
    collection: AGENT_RUNS,
    where: { createdAt: { less_than: runCutoff(now) } },
    select: { runId: true, createdAt: true, isKeeper: true },
    pagination: false,
    depth: 0,
    overrideAccess: true,
    req,
  })
  return docs.map(toStoredRun)
}

/**
 * The final check, as stored at this moment: of these runs, the ones still past the age, stored
 * since links were recorded, and not marked keepers. Only these are deleted, review items included.
 */
async function stillDeletable(
  req: PayloadRequest,
  ids: readonly number[],
  now: number,
  since: string,
): Promise<number[]> {
  const where: Where = {
    and: [
      { id: { in: [...ids] } },
      { createdAt: { less_than: runCutoff(now) } },
      { createdAt: { greater_than_equal: since } },
      { isKeeper: { not_equals: true } },
    ],
  }
  const { docs } = await req.payload.find({
    collection: AGENT_RUNS,
    where,
    select: {},
    pagination: false,
    depth: 0,
    overrideAccess: true,
    req,
  })
  return docs.map((doc) => doc.id)
}

/**
 * Applies the owner's retention rule to the run log (#1698), and says how many runs went. The
 * rule is checked once to choose the runs, and again just before they are deleted, so an item
 * published in between keeps its run; a last read of the age and the keeper mark picks exactly the
 * runs deleted. A run's review
 * items go with it: they belong to the run, and an item can't be stored without one.
 */
export async function deleteExpiredRuns(
  req: PayloadRequest,
  published: PublishedReach,
  now = Date.now(),
): Promise<number> {
  // Fail closed: with no record of when links started, nothing is deleted
  const since = await linksRecordedSince(req)
  if (since === null) return 0
  const old = await findOldRuns(req, now)
  if (old.length === 0) return 0
  const chosen = new Set(toExpiredRunIds(old, await outcomesOf(req, published, old), now, since))
  if (chosen.size === 0) return 0
  // Checked again at delete time: what was published since the first check keeps its run
  const candidates = old.filter((run) => chosen.has(run.id))
  const keptNow = runsBehindPublished(await outcomesOf(req, published, candidates))
  const expired = candidates.filter((run) => !keptNow.has(run.runId))
  if (expired.length === 0) return 0
  const ids = await stillDeletable(
    req,
    expired.map((run) => run.id),
    now,
    since,
  )
  if (ids.length === 0) return 0
  // Exactly the runs that passed, and their review items first: an item can't outlive its run
  await req.payload.delete({
    collection: AGENT_REVIEW_ITEMS,
    where: { run: { in: ids } },
    overrideAccess: true,
    req,
  })
  const { docs } = await req.payload.delete({
    collection: AGENT_RUNS,
    where: { id: { in: ids } },
    overrideAccess: true,
    req,
  })
  return docs.length
}

/** The task's slug in Payload's jobs queue. */
export const RUN_RETENTION_TASK = 'deleteExpiredAgentRuns'

/**
 * The hourly retention task for the run log: deletes what the rule lets go, then checks every
 * remaining run's keeper mark against the same rule, so a mark a failed save left behind is put
 * right within the hour. It logs counts only. Built by `cms.ts` with the published reads alone.
 */
export const createRunRetentionTask = (
  published: PublishedReach,
): TaskConfig<{
  input: object
  output: { deleted: number; remarked: number }
}> => ({
  slug: RUN_RETENTION_TASK,
  label: 'Delete AI agent runs older than 90 days',
  schedule: RETENTION_SCHEDULE,
  handler: async ({ req }) => {
    const { deleted, remarked } = await withoutPersonalData(RUN_RETENTION_TASK, async () => ({
      deleted: await deleteExpiredRuns(req, published),
      remarked: await refreshEveryKeeper(req, published),
    }))
    req.payload.logger.info(
      `Retention: deleted ${deleted} AI agent runs; ${remarked} keeper marks corrected`,
    )
    return { output: { deleted, remarked } }
  },
})
