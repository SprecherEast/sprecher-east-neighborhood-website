import type { ItemId } from '@/platform/lib'

import type { NewReport, OwnRun, RunLog } from '../domain/ports'

/** A run as the fake holds it: its id, its run id and its owner (`null` for none). */
export type FakeRun = OwnRun & { agent: ItemId | null }

/** A report as the fake holds it, under its run. */
export type FakeReport = NewReport & { id: ItemId; run: ItemId }

/**
 * The run log in memory, held to the same contract as the Payload store
 * (`testing/runLogContract.ts`), for the use cases' tests. Like the Payload store, it serves one
 * request's agent (`caller`): a report on a run that agent does not own is refused and stores
 * nothing, as the review-item hook refuses it. `reports` is what it stored, in order.
 */
export function inMemoryRunLog(
  runs: readonly FakeRun[],
  caller: ItemId,
): RunLog & { reports: FakeReport[] } {
  const reports: FakeReport[] = []
  return {
    reports,
    async findOwnRun(runId, owner) {
      const run = runs.find((each) => each.runId === runId && each.agent === owner)
      return run ? { id: run.id, runId: run.runId } : null
    },
    async ownerOf(runId) {
      return runs.find((each) => each.runId === runId)?.agent
    },
    async ownsRunRecord(run, owner) {
      return runs.some((each) => each.id === run && each.agent === owner)
    },
    async addReport(run, report) {
      if (!runs.some((each) => each.id === run && each.agent === caller)) {
        throw new Error('Not found.')
      }
      const id = `report-${reports.length + 1}`
      reports.push({ ...report, id, run })
      return id
    },
  }
}
