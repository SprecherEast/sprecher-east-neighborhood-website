import type { ItemId } from '@/platform/lib'

import type { NewReport, OwnRun, RunLog } from '../domain/ports'

/** A run as the fake holds it: its id, its run id and its owner (`null` for none). */
export type FakeRun = OwnRun & { agent: ItemId | null }

/** A report as the fake holds it, under its run. */
export type FakeReport = NewReport & { id: ItemId; run: ItemId }

/**
 * The run log in memory, held to the same contract as the Payload store
 * (`testing/runLogContract.ts`), for the use cases' tests. `reports` is what it stored, in order.
 */
export function inMemoryRunLog(runs: readonly FakeRun[]): RunLog & { reports: FakeReport[] } {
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
      const id = `report-${reports.length + 1}`
      reports.push({ ...report, id, run })
      return id
    },
  }
}
