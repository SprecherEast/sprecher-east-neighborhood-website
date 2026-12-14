import { beforeAll, describe, expect, it } from 'vitest'

import type { ItemId } from '@/platform/lib'

import type { NewReport, OwnRun, RunLog } from '../domain/ports'
import type { KeeperMark, StoredRun } from '../domain/runRetention'

/*
 * The run log's storage contract (decision 0026 §3.2, #1930): one suite, run against every store of
 * agent runs and their reports, so the in-memory fake the use cases' tests rely on behaves as the
 * real store does on what the access rules rest on: an agent finds only its own run, the owner of a
 * named run tells apart a run that was never stored and one with no owner, ownership of a stored
 * run is read as stored, two reports on one run both land, and a report on a run the agent does not
 * own is refused and stores nothing (the store's own lock, behind the use cases). And on what the
 * run log's upkeep rests on (#1931): runs are read by run id, stored id or age, as stored; a keeper
 * mark reads back as written; reports name the items they point at; the last read before deleting
 * keeps every keeper, every run too young and every run stored before links were recorded; a
 * deletion takes exactly the runs named, their reports with them; and an id the store never gave
 * names nothing, so it marks and deletes nothing. No case names the store it runs on.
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
  /** When the store says it began recording what runs lead to */
  linksSince: string
  /** Stores a run with no owner past access, as stored at `storedAt`, with this mark when given */
  seedRun(runId: string, storedAt: string, mark?: KeeperMark): Promise<StoredRun>
  /** Stores a report under `run` past access, pointing at this item when given; its id */
  seedReport(run: ItemId, target?: { kind: 'events' | 'posts'; item: ItemId }): Promise<ItemId>
}

const KEEPER: KeeperMark = { isKeeper: true, keptFor: 'posts 7: Road work' }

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

    describe('runsNamed and everyRun', () => {
      it('reads runs by run id, by stored id or both, as stored', async () => {
        const a = await f.seedRun('named-a', '2004-01-01T00:00:00.000Z')
        const b = await f.seedRun('named-b', '2004-02-01T00:00:00.000Z', KEEPER)
        expect(await f.runLog.runsNamed({ runIds: ['named-a'] })).toEqual([
          { ...a, isKeeper: false },
        ])
        expect(await f.runLog.runsNamed({ ids: [b.id] })).toEqual([{ ...b, isKeeper: true }])
        expect(await f.runLog.runsNamed({ runIds: ['named-a'], ids: [b.id] })).toHaveLength(2)
      })

      it('reads nothing for nothing named, a run never stored or an id it never gave', async () => {
        expect(await f.runLog.runsNamed({})).toEqual([])
        expect(await f.runLog.runsNamed({ runIds: [], ids: [] })).toEqual([])
        expect(await f.runLog.runsNamed({ runIds: ['never-stored'] })).toEqual([])
        expect(await f.runLog.runsNamed({ ids: ['not-an-id'] })).toEqual([])
      })

      it('reads every stored run, whoever owns it', async () => {
        const seeded = await f.seedRun('every-a', '2005-01-01T00:00:00.000Z')
        const every = await f.runLog.everyRun()
        expect(every).toContainEqual({ ...seeded, isKeeper: false })
        expect(every.map((run) => run.id)).toEqual(
          expect.arrayContaining([f.runs.own.id, f.runs.others.id, f.runs.ownerless.id]),
        )
      })
    })

    describe('runsStoredBefore', () => {
      it('reads the runs the site stored before the cutoff, and none after it', async () => {
        const old = await f.seedRun('before-old', '2001-01-01T00:00:00.000Z')
        const young = await f.seedRun('before-young', '2003-01-01T00:00:00.000Z')
        const ids = (await f.runLog.runsStoredBefore('2002-01-01T00:00:00.000Z')).map(
          (run) => run.id,
        )
        expect(ids).toContain(old.id)
        expect(ids).not.toContain(young.id)
      })
    })

    describe('marksOf and setMark', () => {
      it('reads a run’s mark as written, and an unmarked run as no keeper', async () => {
        const run = await f.seedRun('marked', '2006-01-01T00:00:00.000Z')
        expect(await f.runLog.marksOf([run.id])).toEqual(
          new Map([[run.id, { isKeeper: false, keptFor: null }]]),
        )
        await f.runLog.setMark(run.id, KEEPER)
        expect(await f.runLog.marksOf([run.id])).toEqual(new Map([[run.id, KEEPER]]))
        expect(await f.runLog.runsNamed({ ids: [run.id] })).toEqual([{ ...run, isKeeper: true }])
      })

      it('has no mark for an id it never gave', async () => {
        expect(await f.runLog.marksOf(['not-an-id'])).toEqual(new Map())
        expect(await f.runLog.marksOf([])).toEqual(new Map())
      })

      it('writes no mark for an id it never gave, or a run it does not store', async () => {
        const before = await f.runLog.everyRun()
        await expect(f.runLog.setMark('not-an-id', KEEPER)).resolves.toBeUndefined()
        await expect(f.runLog.setMark('999999999', KEEPER)).resolves.toBeUndefined()
        expect(await f.runLog.everyRun()).toEqual(before)
      })
    })

    describe('reportTargets and runsReportingOn', () => {
      it('names the items the asked runs’ reports point at, and no report pointing nowhere', async () => {
        const first = await f.seedRun('target-1', '2007-01-01T00:00:00.000Z')
        const second = await f.seedRun('target-2', '2007-01-01T00:00:00.000Z')
        const notAsked = await f.seedRun('target-3', '2007-01-01T00:00:00.000Z')
        await f.seedReport(first.id, { kind: 'posts', item: '701' })
        await f.seedReport(first.id)
        await f.seedReport(second.id, { kind: 'events', item: '702' })
        await f.seedReport(notAsked.id, { kind: 'posts', item: '703' })
        const targets = await f.runLog.reportTargets([first, second])
        expect(targets).toHaveLength(2)
        expect(targets).toEqual(
          expect.arrayContaining([
            { runId: 'target-1', kind: 'posts', item: '701' },
            { runId: 'target-2', kind: 'events', item: '702' },
          ]),
        )
        expect(await f.runLog.reportTargets([])).toEqual([])
      })

      it('reads the runs whose reports point at an item, of that kind only', async () => {
        const run = await f.seedRun('reporting', '2008-01-01T00:00:00.000Z')
        await f.seedReport(run.id, { kind: 'events', item: '801' })
        expect(await f.runLog.runsReportingOn('events', '801')).toEqual([run.id])
        expect(await f.runLog.runsReportingOn('posts', '801')).toEqual([])
        expect(await f.runLog.runsReportingOn('events', 'not-an-id')).toEqual([])
      })
    })

    describe('stillDeletable', () => {
      const cutoff = '2011-01-01T00:00:00.000Z'
      const since = '2010-01-01T00:00:00.000Z'

      it('keeps only runs past the cutoff, stored since links were recorded, and no keeper', async () => {
        const due = await f.seedRun('due', '2010-05-01T00:00:00.000Z')
        const keeper = await f.seedRun('due-keeper', '2010-05-01T00:00:00.000Z', KEEPER)
        const beforeLinks = await f.seedRun('due-before-links', '2009-01-01T00:00:00.000Z')
        const young = await f.seedRun('due-young', '2011-06-01T00:00:00.000Z')
        const atSince = await f.seedRun('due-at-since', since)
        const ids = [due.id, keeper.id, beforeLinks.id, young.id, atSince.id, 'not-an-id']
        expect((await f.runLog.stillDeletable(ids, cutoff, since)).sort()).toEqual(
          [due.id, atSince.id].sort(),
        )
      })

      it('names nothing for no ids, or ids it never gave', async () => {
        expect(await f.runLog.stillDeletable([], cutoff, since)).toEqual([])
        expect(await f.runLog.stillDeletable(['not-an-id'], cutoff, since)).toEqual([])
      })
    })

    describe('deleteWithReports', () => {
      it('deletes exactly the runs named, with their reports, and says how many', async () => {
        const gone = await f.seedRun('delete-gone', '2012-01-01T00:00:00.000Z')
        const kept = await f.seedRun('delete-kept', '2012-01-01T00:00:00.000Z')
        await f.seedReport(gone.id, { kind: 'posts', item: '1201' })
        await f.seedReport(kept.id, { kind: 'posts', item: '1202' })
        expect(await f.runLog.deleteWithReports([gone.id])).toBe(1)
        expect(await f.runLog.runsNamed({ ids: [gone.id, kept.id] })).toEqual([
          { ...kept, isKeeper: false },
        ])
        expect(await f.reportsOn(gone.id)).toEqual([])
        expect(await f.reportsOn(kept.id)).toHaveLength(1)
      })

      it('deletes nothing for no ids, or ids it never gave', async () => {
        const before = (await f.runLog.everyRun()).length
        expect(await f.runLog.deleteWithReports([])).toBe(0)
        expect(await f.runLog.deleteWithReports(['not-an-id'])).toBe(0)
        expect(await f.runLog.everyRun()).toHaveLength(before)
      })
    })

    describe('linksRecordedSince', () => {
      it('reads when the store began recording what runs lead to', async () => {
        expect(await f.runLog.linksRecordedSince()).toBe(f.linksSince)
      })
    })
  })
}
