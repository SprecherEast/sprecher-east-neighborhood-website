import type { ChangedItem, PublishedReads, RunLinks, RunLog, RunsNamed } from '../../domain/ports'
import { keeperMark, type RunOutcome, type StoredRun, stickyMark } from '../../domain/runRetention'
import { outcomesOf } from './outcomes'

/*
 * The run log's keeper mark (#1698, #1931): `isKeeper` (shown as "Keeper") and `keptFor` on each run
 * say that an item behind it has been published, and which, so the retention rule keeps it for good.
 * They are worked out from the same rule as the cleanup (`keeperMark`, `stickyMark`), never typed
 * in: the server writes them whenever something that decides them changes (an event or post that
 * names the run is saved or deleted, or a report is added to it), and the hourly task checks every
 * run again. Once set, the mark is never cleared (the owner's decision of 2026-12-04), so
 * unpublishing or deleting the item keeps it.
 */

/** The run log as the keeper refresh reads and writes it. */
export type KeeperLog = Pick<
  RunLog,
  'reportTargets' | 'marksOf' | 'setMark' | 'runsNamed' | 'everyRun' | 'runsReportingOn'
>

/**
 * Writes each run's mark where it differs from what is stored, and says how many changed.
 * `extra` adds facts the store no longer holds, such as an item deleted just now.
 */
async function remark(
  runLog: KeeperLog,
  published: PublishedReads,
  runs: readonly StoredRun[],
  extra: readonly RunOutcome[] = [],
): Promise<number> {
  if (runs.length === 0) return 0
  const outcomes = [...(await outcomesOf(runLog, published, runs)), ...extra]
  const stored = await runLog.marksOf(runs.map((run) => run.id))
  let changed = 0
  for (const run of runs) {
    const now = stored.get(run.id)
    if (!now) continue
    const mark = stickyMark(now, keeperMark(run.runId, outcomes))
    if (now.isKeeper === mark.isKeeper && now.keptFor === mark.keptFor) continue
    await runLog.setMark(run.id, mark)
    changed++
  }
  return changed
}

/** Puts right the mark of the runs with these run ids or stored ids. */
export async function refreshKeepers(
  runLog: KeeperLog,
  published: PublishedReads,
  which: RunsNamed,
): Promise<number> {
  return remark(runLog, published, await runLog.runsNamed(which))
}

/** Checks every run's mark: the retention task's hourly pass. */
export async function refreshEveryKeeper(
  runLog: KeeperLog,
  published: PublishedReads,
): Promise<number> {
  return remark(runLog, published, await runLog.everyRun())
}

/** The runs these versions of an item name, each once. */
const namedRuns = (...links: (RunLinks | null | undefined)[]): string[] => [
  ...new Set(
    links.flatMap((link) =>
      [link?.agentRunId, link?.sourceRunId].filter((id): id is string => typeof id === 'string'),
    ),
  ),
]

/**
 * After an event or post changes: the runs it names now or named before, or that reported on it,
 * may gain their mark. A published item deleted just now is gone from the store, but it was
 * published, so it still counts.
 */
export async function refreshAfterItem(
  runLog: KeeperLog,
  published: PublishedReads,
  item: ChangedItem,
  { previous, deleted = false }: { previous?: RunLinks | null; deleted?: boolean } = {},
): Promise<number> {
  const ids = await runLog.runsReportingOn(item.kind, item.id)
  const runIds = namedRuns(item, previous)
  if (ids.length === 0 && runIds.length === 0) return 0
  const runs = await runLog.runsNamed({ runIds, ids })
  const ref = { collection: item.kind, id: item.id, title: item.title }
  const extra =
    deleted && item.published
      ? runs.map((run) => ({ runId: run.runId, published: true, item: ref }))
      : []
  return remark(runLog, published, runs, extra)
}
