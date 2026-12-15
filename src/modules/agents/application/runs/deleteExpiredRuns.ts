import type { PublishedReads, RunLog } from '../../domain/ports'
import { runCutoff, runsBehindPublished, toExpiredRunIds } from '../../domain/runRetention'
import { outcomesOf } from './outcomes'

/** The run log as the cleanup reads and deletes it. */
export type CleanupLog = Pick<
  RunLog,
  | 'linksRecordedSince'
  | 'runsStoredBefore'
  | 'reportTargets'
  | 'stillDeletable'
  | 'deleteWithReports'
>

/**
 * Applies the owner's retention rule to the run log (#1698, #1931), and says how many runs went.
 * It fails closed at every step: with no record of when links began, nothing is deleted; the rule
 * is checked once to choose the runs, and again just before they are deleted, so an item published
 * in between keeps its run; and a last read of the age and the keeper mark picks exactly the runs
 * deleted. A run's reports go with it: they belong to the run, and a report can't be stored
 * without one. A read that fails stops the pass, and nothing is deleted.
 */
export async function deleteExpiredRuns(
  runLog: CleanupLog,
  published: PublishedReads,
  now: number,
): Promise<number> {
  // Fail closed: with no record of when links started, nothing is deleted
  const since = await runLog.linksRecordedSince()
  if (since === null) return 0
  const cutoff = runCutoff(now)
  const old = await runLog.runsStoredBefore(cutoff)
  if (old.length === 0) return 0
  const chosen = new Set(toExpiredRunIds(old, await outcomesOf(runLog, published, old), now, since))
  if (chosen.size === 0) return 0
  // Checked again at delete time: what was published since the first check keeps its run
  const candidates = old.filter((run) => chosen.has(run.id))
  const keptNow = runsBehindPublished(await outcomesOf(runLog, published, candidates))
  const expired = candidates.filter((run) => !keptNow.has(run.runId))
  if (expired.length === 0) return 0
  const ids = await runLog.stillDeletable(
    expired.map((run) => run.id),
    cutoff,
    since,
  )
  if (ids.length === 0) return 0
  // Exactly the runs that passed, and their reports with them
  return runLog.deleteWithReports(ids)
}
