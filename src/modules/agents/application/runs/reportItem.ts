import type { Caller } from '../../domain/caller'
import type { NewReport, Reported, RunLog } from '../../domain/ports'
import { requireOwnRun } from './requireOwnRun'

/**
 * Adds an item for an editor on the caller's own run (#336, #1930): something to review, an update
 * or a cancellation to existing content, or a source item it rejected. Each report is its own
 * item, so two at once both land, and the content it points at is never changed. A run that is not
 * the caller's is "not found", and nothing is stored.
 */
export async function reportItem(
  runLog: Pick<RunLog, 'findOwnRun' | 'addReport'>,
  caller: Caller | null,
  { runId, ...report }: NewReport & { runId: string },
): Promise<Reported | 'not-found'> {
  const run = await requireOwnRun(runLog, caller, runId)
  if (run === 'not-found') return run
  return { status: 'reported', runId, id: await runLog.addReport(run.id, report) }
}
