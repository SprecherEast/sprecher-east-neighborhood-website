import type { PublishedReads, RunLog } from '../../domain/ports'
import {
  type ItemRef,
  PUBLISHED_TYPES,
  type RunOutcome,
  type StoredRun,
} from '../../domain/runRetention'

/*
 * What runs led to (#1698), in the run log rule's own shapes (`domain/runRetention.ts`), for the
 * keeper marks and the cleanup alike, so both read the same facts (#1931). What is published is
 * read only through each area's published reads (#1874), of the kinds the rule lists
 * (`PUBLISHED_TYPES`, events first); what reports point at comes from the run log port.
 */

/**
 * The published items that name one of these runs: as the run that suggested them
 * (`agentRunId`) or as the run they were reviewed from (`sourceRunId`).
 */
async function publishedNaming(
  published: PublishedReads,
  runIds: readonly string[],
): Promise<RunOutcome[]> {
  const found = await Promise.all(
    PUBLISHED_TYPES.map(async (collection) => {
      const items = await published[collection].fromRuns(runIds)
      return items.flatMap((entry) => {
        const item: ItemRef = { collection, id: entry.id, title: entry.title }
        return [entry.agentRunId, entry.sourceRunId]
          .filter((runId): runId is string => typeof runId === 'string' && runIds.includes(runId))
          .map((runId) => ({ runId, published: true, item }))
      })
    }),
  )
  return found.flat()
}

/** The items these runs' reports pointed at, and whether each is published now. */
async function reportedItems(
  runLog: Pick<RunLog, 'reportTargets'>,
  published: PublishedReads,
  runs: readonly StoredRun[],
): Promise<RunOutcome[]> {
  const targets = await runLog.reportTargets(runs)
  const live = new Map<string, ItemRef>()
  for (const collection of PUBLISHED_TYPES) {
    const ids = targets.filter((t) => t.kind === collection).map((t) => t.item)
    if (ids.length === 0) continue
    for (const found of await published[collection].among(ids)) {
      live.set(`${collection}:${found.id}`, { collection, id: found.id, title: found.title })
    }
  }
  return targets.map(({ runId, kind, item: id }) => {
    const item = live.get(`${kind}:${id}`)
    return item ? { runId, published: true, item } : { runId, published: false }
  })
}

/** What each of these runs led to, as it stands right now. */
export async function outcomesOf(
  runLog: Pick<RunLog, 'reportTargets'>,
  published: PublishedReads,
  runs: readonly StoredRun[],
): Promise<RunOutcome[]> {
  if (runs.length === 0) return []
  const [named, reported] = await Promise.all([
    publishedNaming(
      published,
      runs.map((run) => run.runId),
    ),
    reportedItems(runLog, published, runs),
  ])
  return [...named, ...reported]
}
