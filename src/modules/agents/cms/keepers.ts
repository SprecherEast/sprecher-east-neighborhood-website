import type {
  CollectionAfterChangeHook,
  CollectionAfterDeleteHook,
  CollectionConfig,
  PayloadRequest,
} from 'payload'

import { keeperMark, type RunOutcome, type StoredRun, stickyMark } from '../domain/runRetention'
import { AGENT_RUNS } from './agentRuns'
import { findRuns, outcomesOf, runsReportingOn, toStoredRun } from './runOutcomes'
import type { PublishedReach } from './tools/suggestionStores'

/**
 * The run log's keeper mark (#1698): `isKeeper` (shown as "Keeper") and `keptFor` on each run say
 * that an item behind it has been published, and which, so the retention rule keeps it for good.
 * They are worked out from the same rule as the cleanup (`keeperMark`, `stickyMark`,
 * `domain/runRetention.ts`), never typed in: the server writes them whenever something that
 * decides them changes (an event or post that names the run is saved or deleted, or a report is
 * added to it), and the hourly retention task checks every run again. Once set, the mark is never
 * cleared (the owner's decision of 2026-12-04), so unpublishing or deleting the item keeps it.
 * What is published is read through the areas' suggestion contracts alone (`published`, #1874).
 */

/**
 * Writes each run's mark where it differs from what is stored, and says how many changed.
 * `extra` adds facts the database no longer holds, such as an item deleted just now.
 */
async function remark(
  req: PayloadRequest,
  published: PublishedReach,
  runs: readonly StoredRun[],
  extra: readonly RunOutcome[] = [],
): Promise<number> {
  if (runs.length === 0) return 0
  const outcomes = [...(await outcomesOf(req, published, runs)), ...extra]
  const { docs: stored } = await req.payload.find({
    collection: AGENT_RUNS,
    where: { id: { in: runs.map((run) => run.id) } },
    select: { isKeeper: true, keptFor: true },
    pagination: false,
    depth: 0,
    overrideAccess: true,
    req,
  })
  const current = new Map(stored.map((doc) => [doc.id, doc]))
  let changed = 0
  for (const run of runs) {
    const now = current.get(run.id)
    if (!now) continue
    const stored = { isKeeper: now.isKeeper === true, keptFor: now.keptFor ?? null }
    const mark = stickyMark(stored, keeperMark(run.runId, outcomes))
    if (stored.isKeeper === mark.isKeeper && stored.keptFor === mark.keptFor) continue
    await req.payload.update({
      collection: AGENT_RUNS,
      id: run.id,
      data: mark,
      depth: 0,
      overrideAccess: true,
      req,
    })
    changed++
  }
  return changed
}

/** Puts right the mark of the runs with these run ids or record ids. */
export async function refreshKeepers(
  req: PayloadRequest,
  published: PublishedReach,
  which: { runIds?: readonly string[]; ids?: readonly number[] },
): Promise<number> {
  return remark(req, published, await findRuns(req, which))
}

/** Checks every run's mark; the retention task's hourly pass. */
export async function refreshEveryKeeper(
  req: PayloadRequest,
  published: PublishedReach,
): Promise<number> {
  const { docs } = await req.payload.find({
    collection: AGENT_RUNS,
    select: { runId: true, createdAt: true, isKeeper: true },
    pagination: false,
    depth: 0,
    overrideAccess: true,
    req,
  })
  return remark(req, published, docs.map(toStoredRun))
}

type RunLinks = { agentRunId?: string | null; sourceRunId?: string | null }
type ItemDoc = RunLinks & { id: number; title?: string | null; _status?: string | null }
const namedRuns = (...docs: (RunLinks | null | undefined)[]): string[] => [
  ...new Set(
    docs.flatMap((doc) =>
      [doc?.agentRunId, doc?.sourceRunId].filter((id): id is string => typeof id === 'string'),
    ),
  ),
]

/**
 * After an event or post changes: the runs it names, or that reported on it, may gain or lose
 * their mark. A failure is logged and left for the hourly pass, never thrown, so it can't undo or
 * block the save that caused it.
 */
async function afterItem(
  req: PayloadRequest,
  published: PublishedReach,
  collection: string,
  doc: ItemDoc,
  { previous, deleted = false }: { previous?: RunLinks; deleted?: boolean } = {},
) {
  try {
    const ids = await runsReportingOn(req, collection, doc.id)
    const runIds = namedRuns(doc, previous)
    if (ids.length === 0 && runIds.length === 0) return
    const runs = await findRuns(req, { runIds, ids })
    // A published item deleted just now is gone from the database, but it was published
    const item = { collection, id: doc.id, title: doc.title ?? '' }
    const extra =
      deleted && doc._status === 'published'
        ? runs.map((run) => ({ runId: run.runId, published: true, item }))
        : []
    await remark(req, published, runs, extra)
  } catch (error) {
    req.payload.logger.warn(
      { err: error },
      `Keeper marks not refreshed after ${collection} ${doc.id}`,
    )
  }
}

/**
 * For `payload.config.ts` (decision 0008), through `cms.ts`: adds the keeper refresh to events and
 * posts, which the agents module doesn't own, after their own hooks.
 */
export const withRunKeepers =
  (published: PublishedReach) =>
  (collection: CollectionConfig): CollectionConfig => {
    const refreshAfterChange: CollectionAfterChangeHook = async ({
      collection: { slug },
      doc,
      previousDoc,
      req,
    }) => {
      await afterItem(req, published, slug, doc, { previous: previousDoc })
      return doc
    }
    const refreshAfterDelete: CollectionAfterDeleteHook = async ({
      collection: { slug },
      doc,
      req,
    }) => {
      await afterItem(req, published, slug, doc, { deleted: true })
      return doc
    }
    return {
      ...collection,
      hooks: {
        ...collection.hooks,
        afterChange: [...(collection.hooks?.afterChange ?? []), refreshAfterChange],
        afterDelete: [...(collection.hooks?.afterDelete ?? []), refreshAfterDelete],
      },
    }
  }

/** After a report is added or changed: its run may gain or lose its mark. */
export const refreshAfterReport =
  (published: PublishedReach): CollectionAfterChangeHook =>
  async ({ doc, req }) => {
    const run = typeof doc.run === 'number' ? doc.run : doc.run?.id
    try {
      if (typeof run === 'number') await refreshKeepers(req, published, { ids: [run] })
    } catch (error) {
      req.payload.logger.warn({ err: error }, `Keeper mark not refreshed after report ${doc.id}`)
    }
    return doc
  }
