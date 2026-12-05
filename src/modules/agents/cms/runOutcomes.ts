import type { PayloadRequest, Where } from 'payload'

import type { ItemRef, RunOutcome, StoredRun } from '../domain/runRetention'
import { AGENT_REVIEW_ITEMS, AGENT_RUNS } from './agentRuns'

// What runs led to, read from Payload and mapped to the run log rule's own shapes (#1698,
// `domain/runRetention.ts`). Used by the retention task and by the keeper mark, so both read the
// same facts. Access is bypassed on purpose: drafts and other agents' runs are read, and only
// ids, run ids, titles and statuses, never shown to an agent.

/** The collections an agent's suggestions and reports point at. */
const ITEM_COLLECTIONS = ['events', 'posts'] as const
type ItemCollection = (typeof ITEM_COLLECTIONS)[number]

const PUBLISHED: Where = { _status: { equals: 'published' } }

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
  runIds: readonly string[],
): Promise<RunOutcome[]> {
  const found = await Promise.all(
    ITEM_COLLECTIONS.map(async (collection) => {
      const { docs } = await req.payload.find({
        collection,
        where: {
          and: [
            { or: [{ agentRunId: { in: [...runIds] } }, { sourceRunId: { in: [...runIds] } }] },
            PUBLISHED,
          ],
        },
        select: { title: true, agentRunId: true, sourceRunId: true },
        pagination: false,
        depth: 0,
        overrideAccess: true,
        req,
      })
      return docs.flatMap((doc) => {
        const item: ItemRef = { collection, id: doc.id, title: doc.title }
        return [doc.agentRunId, doc.sourceRunId]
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
    const collection = doc.targetCollection as ItemCollection | null | undefined
    return runId && collection && doc.targetId ? [{ runId, collection, id: doc.targetId }] : []
  })
  const live = new Map<string, ItemRef>()
  for (const collection of ITEM_COLLECTIONS) {
    const ids = targets.filter((t) => t.collection === collection).map((t) => t.id)
    if (ids.length === 0) continue
    const { docs: published } = await req.payload.find({
      collection,
      where: { and: [{ id: { in: ids } }, PUBLISHED] },
      select: { title: true },
      pagination: false,
      depth: 0,
      overrideAccess: true,
      req,
    })
    for (const { id, title } of published) {
      live.set(`${collection}:${id}`, { collection, id, title })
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
  runs: readonly StoredRun[],
): Promise<RunOutcome[]> {
  if (runs.length === 0) return []
  const [named, reported] = await Promise.all([
    publishedNaming(
      req,
      runs.map((run) => run.runId),
    ),
    reportedItems(req, runs),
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
