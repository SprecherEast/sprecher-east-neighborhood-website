import { beforeAll, describe, expect, it } from 'vitest'

import type { ItemId } from '@/platform/lib'

import type { NewReport, OwnRun, RunLog } from '../domain/ports'

/*
 * The run log's storage contract (decision 0026 §3.2, #1930): one suite, run against every store of
 * agent runs and their reports, so the in-memory fake the use cases' tests rely on behaves as the
 * real store does on what the access rules rest on: an agent finds only its own run, the owner of a
 * named run tells apart a run that was never stored and one with no owner, ownership of a stored
 * run is read as stored, two reports on one run both land, and a report on a run the agent does not
 * own is refused and stores nothing (the store's own lock, behind the use cases). No case names the store it runs on.
 * Runners: `testing/inMemoryRunLog.test.ts` (the fake) and `data/runs/runLog.payload.test.ts`
 * (Payload, on an in-memory database).
 */

/** A store under test, as the agent `agentId` calls it, seeded once, and the ids it gave. */
export type RunLogFixture = {
  /** The run log of a request made by `agentId` */
  runLog: RunLog
  agentId: ItemId
  otherAgentId: ItemId
  /** Three stored runs: the agent's own, another agent's, and one with no owner */
  runs: Record<'own' | 'others' | 'ownerless', OwnRun>
  /** The summaries of the reports stored under `run`, read past access, in any order */
  reportsOn(run: ItemId): Promise<string[]>
}

/** A report as an agent sends one */
export const REPORT: NewReport = {
  kind: 'needs-review',
  targetCollection: 'posts',
  targetId: null,
  externalId: null,
  summary: 'Check the date.',
  evidence: [{ url: 'https://e.com/a', says: 'Moved.', retrievedAt: '2026-12-01T10:00:00.000Z' }],
  flags: ['missing-date'],
  sourceUrl: 'https://e.com/a',
}

/** Runs the contract against the store `setup` gives. */
export function describeRunLogContract(name: string, setup: () => Promise<RunLogFixture>) {
  describe(`the run log: ${name}`, () => {
    let f: RunLogFixture

    beforeAll(async () => {
      f = await setup()
    }, 60_000)

    describe('findOwnRun', () => {
      it('finds the agent’s own run by its run id', async () => {
        expect(await f.runLog.findOwnRun(f.runs.own.runId, f.agentId)).toEqual(f.runs.own)
      })

      it('finds no run the agent does not own, and no run that was never stored', async () => {
        expect(await f.runLog.findOwnRun(f.runs.others.runId, f.agentId)).toBeNull()
        expect(await f.runLog.findOwnRun(f.runs.ownerless.runId, f.agentId)).toBeNull()
        expect(await f.runLog.findOwnRun('never-stored', f.agentId)).toBeNull()
      })
    })

    describe('ownerOf', () => {
      it('reads the owner of any stored run, the caller’s or not', async () => {
        expect(await f.runLog.ownerOf(f.runs.own.runId)).toBe(f.agentId)
        expect(await f.runLog.ownerOf(f.runs.others.runId)).toBe(f.otherAgentId)
      })

      it('tells apart a run with no owner and a run that was never stored', async () => {
        expect(await f.runLog.ownerOf(f.runs.ownerless.runId)).toBeNull()
        expect(await f.runLog.ownerOf('never-stored')).toBeUndefined()
      })
    })

    describe('ownsRunRecord', () => {
      it('says whether the stored run is the owner’s', async () => {
        expect(await f.runLog.ownsRunRecord(f.runs.own.id, f.agentId)).toBe(true)
        expect(await f.runLog.ownsRunRecord(f.runs.others.id, f.otherAgentId)).toBe(true)
        expect(await f.runLog.ownsRunRecord(f.runs.others.id, f.agentId)).toBe(false)
        expect(await f.runLog.ownsRunRecord(f.runs.ownerless.id, f.agentId)).toBe(false)
      })

      it('treats an id it never gave as naming no run', async () => {
        expect(await f.runLog.ownsRunRecord('not-an-id', f.agentId)).toBe(false)
        expect(await f.runLog.ownsRunRecord(f.runs.own.id, 'not-an-id')).toBe(false)
      })
    })

    describe('addReport', () => {
      it('adds each report as its own item, so two at once both land', async () => {
        const [first, second] = await Promise.all([
          f.runLog.addReport(f.runs.own.id, { ...REPORT, summary: 'First at once.' }),
          f.runLog.addReport(f.runs.own.id, { ...REPORT, summary: 'Second at once.' }),
        ])
        expect(first).not.toBe(second)
        expect(await f.reportsOn(f.runs.own.id)).toEqual(
          expect.arrayContaining(['First at once.', 'Second at once.']),
        )
        expect(await f.reportsOn(f.runs.others.id)).toEqual([])
      })

      it('refuses a report on a run the agent does not own, and stores nothing', async () => {
        const summary = 'Not on this run.'
        await expect(f.runLog.addReport(f.runs.others.id, { ...REPORT, summary })).rejects.toThrow()
        await expect(
          f.runLog.addReport(f.runs.ownerless.id, { ...REPORT, summary }),
        ).rejects.toThrow()
        expect(await f.reportsOn(f.runs.others.id)).toEqual([])
        expect(await f.reportsOn(f.runs.ownerless.id)).toEqual([])
      })
    })
  })
}
