import type { PayloadRequest } from 'payload'

import type { ItemId } from '@/platform/lib'
import { toItemId, toStoredId } from '@/platform/payload/storedId'

import type { ItemRef, RunOutcome, StoredRun } from '../domain/runRetention'
import { AGENT_REVIEW_ITEMS, AGENT_RUNS } from './agentRuns'
import { PUBLISHED_TYPES, type PublishedReach } from './tools/suggestionStores'

// What runs led to, mapped to the run log rule's own shapes (#1698, `domain/runRetention.ts`).
// Used by the retention task and by the keeper mark, so both read the same facts. Events and posts
// are read only through each area's suggestion contract, as what is published now (#1874,
// `publishedOf`): this file queries neither table. Its own collections (runs and review items) are
// read here with access bypassed on purpose: other agents' runs are read, and only ids, run ids,
// titles and statuses, never shown to an agent.

type ItemCollection = (typeof PUBLISHED_TYPES)[number]

/**
 * The stored id of an item a published read answered. One that is no stored id stops the reading
 * (fail closed): dropping it could hide the item a run led to, and the retention pass would then
 * delete that run. The pass deletes nothing that hour and the job logs the error.
 */
const storedIdOf = (collection: ItemCollection, id: ItemId): number => {
  const stored = toStoredId(id)
  if (stored === null) {
    throw new Error(`The published ${collection} read answered an id that is no stored id.`)
  }
  return stored
}

/** A relationship's id, read at depth 0 or populated. */
const idOf = (value: number | { id: number } | null | undefined): number | null =>
  typeof value === 'number' ? value : (value?.id ?? null)

/** The runs with these run ids or record ids, as the rule reads them. */
export async function findRuns(
  req: PayloadRequest,
  { runIds = [], ids = [] }: { runIds?: readonly string[]; ids?: readonly number[] },
): Promise<StoredRun[]> {
  if (runIds.length === 0 && ids.length === 0) return []
  const { docs } = await req.payload.find({
    collection: AGENT_RUNS,
    where: { or: [{ runId: { in: [...runIds] } }, { id: { in: [...ids] } }] },
    select: { runId: true, createdAt: true, isKeeper: true },
    pagination: false,
    depth: 0,
    overrideAccess: true,
    req,
  })
  return docs.map(toStoredRun)
}

/** A run record as the rule reads it. */
export const toStoredRun = (doc: {
  id: number
  runId: string
  createdAt: string
  isKeeper?: boolean | null
}): StoredRun => ({
  id: doc.id,
  runId: doc.runId,
  storedAt: doc.createdAt,
  isKeeper: doc.isKeeper === true,
})

/**
 * The published items that name one of these runs: as the run that suggested them
 * (`agentRunId`) or as the run they were reviewed from (`sourceRunId`).
 */
async function publishedNaming(
  req: PayloadRequest,
  published: PublishedReach,
  runIds: readonly string[],
): Promise<RunOutcome[]> {
  const found = await Promise.all(
    PUBLISHED_TYPES.map(async (collection) => {
      const items = await published[collection](req).fromRuns(runIds)
      return items.flatMap((entry) => {
        const item: ItemRef = {
          collection,
          id: storedIdOf(collection, entry.id),
          title: entry.title,
        }
        return [entry.agentRunId, entry.sourceRunId]
          .filter((runId): runId is string => typeof runId === 'string' && runIds.includes(runId))
          .map((runId) => ({ runId, published: true, item }))
      })
    }),
  )
  return found.flat()
}

/** The existing items these runs' reports pointed at, and whether each is published now. */
async function reportedItems(
  req: PayloadRequest,
  published: PublishedReach,
  runs: readonly StoredRun[],
): Promise<RunOutcome[]> {
  const { docs } = await req.payload.find({
    collection: AGENT_REVIEW_ITEMS,
    where: { and: [{ run: { in: runs.map((run) => run.id) } }, { targetId: { exists: true } }] },
    select: { run: true, targetCollection: true, targetId: true },
    pagination: false,
    depth: 0,
    overrideAccess: true,
    req,
  })
  const runIdOf = new Map(runs.map((run) => [run.id, run.runId]))
  const targets = docs.flatMap((doc) => {
    const runId = runIdOf.get(idOf(doc.run) ?? -1)
    const collection = doc.targetCollection
    return runId && collection && doc.targetId ? [{ runId, collection, id: doc.targetId }] : []
  })
  const live = new Map<string, ItemRef>()
  for (const collection of PUBLISHED_TYPES) {
    const ids = targets.filter((t) => t.collection === collection).map((t) => toItemId(t.id))
    if (ids.length === 0) continue
    for (const found of await published[collection](req).among(ids)) {
      const id = storedIdOf(collection, found.id)
      live.set(`${collection}:${id}`, { collection, id, title: found.title })
    }
  }
  return targets.map(({ runId, collection, id }) => {
    const item = live.get(`${collection}:${id}`)
    return item ? { runId, published: true, item } : { runId, published: false }
  })
}

/** What each of these runs led to, as it stands right now. */
export async function outcomesOf(
  req: PayloadRequest,
  published: PublishedReach,
  runs: readonly StoredRun[],
): Promise<RunOutcome[]> {
  if (runs.length === 0) return []
  const [named, reported] = await Promise.all([
    publishedNaming(
      req,
      published,
      runs.map((run) => run.runId),
    ),
    reportedItems(req, published, runs),
  ])
  return [...named, ...reported]
}

/** The runs whose reports point at this item: a change to it can change their keeper mark. */
export async function runsReportingOn(
  req: PayloadRequest,
  collection: string,
  id: number,
): Promise<number[]> {
  const { docs } = await req.payload.find({
    collection: AGENT_REVIEW_ITEMS,
    where: { and: [{ targetCollection: { equals: collection } }, { targetId: { equals: id } }] },
    select: { run: true },
    pagination: false,
    depth: 0,
    overrideAccess: true,
    req,
  })
  return docs.flatMap((doc) => {
    const run = idOf(doc.run)
    return run === null ? [] : [run]
  })
}
