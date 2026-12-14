import type { ItemId } from '@/platform/lib'

import type { NewReport, OwnRun, RunLog } from '../domain/ports'
import type { KeeperMark, StoredRun } from '../domain/runRetention'

/**
 * A run as the fake holds it: its id, its run id and its owner (`null` for none), and for the
 * upkeep when the site stored it and its keeper mark (unmarked when not given).
 */
export type FakeRun = OwnRun & { agent: ItemId | null; storedAt?: string; mark?: KeeperMark }

/** A report as the fake holds it, under its run. */
export type FakeReport = NewReport & { id: ItemId; run: ItemId }

/** When a fake run was stored, unless it says. */
export const FAKE_STORED_AT = '2026-12-01T00:00:00.000Z'

/**
 * What a seeded report points at: a kind and an item, either of which may be missing or a kind the
 * tools never send, as an admin could store one past every check.
 */
export type SeededTarget = { kind: string | null; item: ItemId | null }

/** The fake's options: when it began recording what runs lead to (`null`: it can't tell). */
export type FakeRunLogOptions = { linksSince?: string | null }

const UNMARKED: KeeperMark = { isKeeper: false, keptFor: null }

/** What a seeded report says: only where it points matters to the run log. */
const SEEDED_REPORT: NewReport = {
  kind: 'needs-review',
  summary: 'Seeded for the test.',
  evidence: [],
  flags: [],
  sourceUrl: null,
}

/**
 * The run log in memory, held to the same contract as the Payload store
 * (`testing/runLogContract.ts`), for the use cases' tests. Like the Payload store, it serves one
 * request's agent (`caller`): a report on a run that agent does not own is refused and stores
 * nothing, as the review-item hook refuses it. `runs` is what it stores now and `reports` what it
 * stored, in order; a test may add a run to `runs` past every check, as an admin would, and adds a
 * report with `seedReport`, which takes its id from the same counter as `addReport`.
 */
export function inMemoryRunLog(
  seeded: readonly FakeRun[],
  caller: ItemId,
  { linksSince = '2026-01-01T00:00:00.000Z' }: FakeRunLogOptions = {},
): RunLog & {
  runs: FakeRun[]
  reports: FakeReport[]
  /** Stores a report under `run` past every check, pointing at `target` when given; its id. */
  seedReport(run: ItemId, target?: SeededTarget): ItemId
} {
  const runs = [...seeded]
  const reports: FakeReport[] = []
  let nextReport = 1
  const newReportId = () => `report-${nextReport++}`
  const storedAt = (run: FakeRun) => run.storedAt ?? FAKE_STORED_AT
  const stored = (run: FakeRun): StoredRun => ({
    id: run.id,
    runId: run.runId,
    storedAt: storedAt(run),
    isKeeper: run.mark?.isKeeper === true,
  })
  return {
    runs,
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
      const id = newReportId()
      reports.push({ ...report, id, run })
      return id
    },
    seedReport(run, target) {
      const id = newReportId()
      reports.push({
        ...SEEDED_REPORT,
        id,
        run,
        // A kind the tools never send is stored as given, as an admin could
        targetCollection: (target?.kind ?? null) as FakeReport['targetCollection'],
        targetId: target?.item ?? null,
      })
      return id
    },
    async runsNamed({ runIds = [], ids = [] }) {
      return runs.filter((run) => runIds.includes(run.runId) || ids.includes(run.id)).map(stored)
    },
    async everyRun() {
      return runs.map(stored)
    },
    async runsStoredBefore(cutoff) {
      return runs.filter((run) => storedAt(run) < cutoff).map(stored)
    },
    async marksOf(ids) {
      return new Map(
        runs.filter((run) => ids.includes(run.id)).map((run) => [run.id, run.mark ?? UNMARKED]),
      )
    },
    async setMark(id, mark) {
      const run = runs.find((each) => each.id === id)
      if (run) run.mark = { ...mark }
    },
    async reportTargets(asked) {
      const runIdOf = new Map(asked.map((run) => [run.id, run.runId]))
      return reports.flatMap(({ run, targetCollection, targetId }) => {
        const runId = runIdOf.get(run)
        if (!runId || !targetCollection || !targetId) return []
        return [{ runId, kind: targetCollection, item: targetId }]
      })
    },
    async runsReportingOn(kind, item) {
      return reports
        .filter((report) => report.targetCollection === kind && report.targetId === item)
        .map((report) => report.run)
    },
    async stillDeletable(ids, cutoff, since) {
      return runs
        .filter(
          (run) =>
            ids.includes(run.id) &&
            storedAt(run) < cutoff &&
            storedAt(run) >= since &&
            run.mark?.isKeeper !== true,
        )
        .map((run) => run.id)
    },
    async deleteWithReports(ids) {
      const gone = runs.filter((run) => ids.includes(run.id))
      const keptReports = reports.filter((report) => !ids.includes(report.run))
      reports.splice(0, reports.length, ...keptReports)
      for (const run of gone) runs.splice(runs.indexOf(run), 1)
      return gone.length
    },
    async linksRecordedSince() {
      return linksSince
    },
  }
}
