import { describe, expect, it } from 'vitest'

import type { PlanSource } from '../domain/ports'
import type { PlanIssueState, RawIssue, RawMilestone } from '../domain/types'
import { fakeIssue, fakeMilestone } from './inMemoryPlanSource'

/*
 * The Roadmap plan source's contract (decision 0026 §3.2): one suite, run against every source of
 * the plan, so the in-memory fake the use-case tests rely on behaves as the real source does on what
 * matters: what comes back with each epic, what never counts as an issue, how a closed issue reads,
 * what a due date is, label names, and a source that can't be read. No case names the tracker that
 * runs them. Runners: `testing/inMemoryPlanSource.test.ts` (the fake) and `data/github.test.ts`
 * (GitHub, with its answers stubbed).
 */

/** What a source's error message must never hold: a harness's unreadable source answers with it. */
export const UNREADABLE_ANSWER = 'secret-detail'

/** An issue to store. `pullRequest` marks a pull request, which the tracker lists beside issues. */
export type SeedIssue = Pick<RawIssue, 'number'> &
  Partial<Omit<RawIssue, 'number'>> & { pullRequest?: true }

/** A milestone to store; `due` is the day it is due, as `YYYY-MM-DD`, or a day and a time of day. */
export type SeedMilestone = Pick<RawMilestone, 'number'> &
  Partial<Omit<RawMilestone, 'number' | 'dueOn'>> & { due?: string }

export type SeedPlan = {
  milestones?: SeedMilestone[]
  epics?: { epic: SeedIssue; children?: SeedIssue[] }[]
}

/** A source under test: `seed` gives one holding exactly this plan, `unreadable` one that can't be read. */
export type PlanSourceHarness = {
  seed(plan: SeedPlan): Promise<PlanSource>
  unreadable(): Promise<PlanSource>
}

/** The issue a source should give for a seed: the seed's fields, the rest plain. */
export const expectedIssue = ({ pullRequest: _pullRequest, ...fields }: SeedIssue): RawIssue =>
  fakeIssue(fields)

/** The milestone a source should give: its due day at midnight UTC. */
export const expectedMilestone = ({ due, ...fields }: SeedMilestone): RawMilestone =>
  fakeMilestone({ ...fields, dueOn: due ? `${due.slice(0, 10)}T00:00:00.000Z` : null })

const closedAs = (state: PlanIssueState) => ({ state, closedAt: '2026-11-05T10:00:00Z' })

/** Runs the contract against the source `setup` gives. */
export function describePlanSourceContract(name: string, setup: () => Promise<PlanSourceHarness>) {
  describe(`the Roadmap plan source: ${name}`, () => {
    it('gives the milestones, and each epic with the sub-issues it lists', async () => {
      const closedMilestone: SeedMilestone = {
        number: 1,
        title: 'First',
        description: 'The first one',
        state: 'closed',
      }
      const epic: SeedIssue = {
        number: 10,
        title: 'Epic',
        body: 'About it',
        labels: ['epic'],
        milestoneNumber: 1,
      }
      const seed: SeedPlan = {
        milestones: [closedMilestone, { number: 2, due: '2027-01-30' }],
        epics: [
          {
            epic,
            children: [{ number: 11, milestoneNumber: 1 }, { number: 12 }],
          },
          { epic: { number: 20, labels: ['epic'] } },
        ],
      }

      const plan = await (await setup()).seed(seed).then((source) => source.read())

      expect(plan.milestones.map((m) => m.number).sort()).toEqual([1, 2])
      expect(plan.milestones.find((m) => m.number === 1)).toEqual(
        expectedMilestone(closedMilestone),
      )
      const byNumber = (n: number) => plan.epics.find((e) => e.epic.number === n)
      expect(byNumber(10)?.epic).toEqual(expectedIssue(epic))
      expect(
        byNumber(10)
          ?.children.map((c) => c.number)
          .sort(),
      ).toEqual([11, 12])
      expect(byNumber(10)?.children.find((c) => c.number === 11)).toEqual(
        expectedIssue({ number: 11, milestoneNumber: 1 }),
      )
      expect(byNumber(20)?.children).toEqual([])
    })

    it('never gives a pull request as an epic or as a sub-issue', async () => {
      const source = await (
        await setup()
      ).seed({
        epics: [
          {
            epic: { number: 10, labels: ['epic'] },
            children: [{ number: 11 }, { number: 12, pullRequest: true }],
          },
          { epic: { number: 13, labels: ['epic'], pullRequest: true } },
        ],
      })

      const { epics } = await source.read()

      expect(epics.map((e) => e.epic.number)).toEqual([10])
      expect(epics[0]?.children.map((c) => c.number)).toEqual([11])
    })

    it('reads an open issue as open, a closed one as done, and one closed as "we decided not to" as not planned', async () => {
      const source = await (
        await setup()
      ).seed({
        epics: [
          {
            epic: { number: 10, labels: ['epic'] },
            children: [
              { number: 11 },
              { number: 12, ...closedAs('done') },
              { number: 13, ...closedAs('not-planned') },
            ],
          },
          { epic: { number: 20, labels: ['epic'], ...closedAs('done') } },
        ],
      })

      const { epics } = await source.read()

      const states = (epics.find((e) => e.epic.number === 10)?.children ?? []).map((c) => [
        c.number,
        c.state,
        c.closedAt,
      ])
      expect(states.sort()).toEqual([
        [11, 'open', null],
        [12, 'done', '2026-11-05T10:00:00Z'],
        [13, 'not-planned', '2026-11-05T10:00:00Z'],
      ])
      expect(epics.find((e) => e.epic.number === 20)?.epic.state).toBe('done')
    })

    it('keeps a due date as a day at midnight UTC, whatever time of day the tracker gives', async () => {
      const source = await (
        await setup()
      ).seed({
        milestones: [
          { number: 1, due: '2027-01-30' },
          { number: 2, due: '2027-01-30T08:00:00Z' },
          { number: 3 },
        ],
      })

      const { milestones } = await source.read()

      expect(milestones.sort((a, b) => a.number - b.number).map((m) => m.dueOn)).toEqual([
        '2027-01-30T00:00:00.000Z',
        '2027-01-30T00:00:00.000Z',
        null,
      ])
    })

    it('gives labels as plain names, and an empty text for a missing description or body', async () => {
      const source = await (
        await setup()
      ).seed({
        milestones: [{ number: 1 }],
        epics: [{ epic: { number: 10, labels: ['epic', 'area: roadmap'], body: '' } }],
      })

      const { milestones, epics } = await source.read()

      expect(epics[0]?.epic.labels).toEqual(['epic', 'area: roadmap'])
      expect(epics[0]?.epic.body).toBe('')
      expect(milestones[0]?.description).toBe('')
    })

    it('rejects when it cannot be read, and the error holds nothing of what the source answered', async () => {
      const source = await (await setup()).unreadable()

      const error = await source.read().then(
        () => undefined,
        (e: unknown) => e,
      )

      expect(error).toBeInstanceOf(Error)
      expect((error as Error).message).not.toContain(UNREADABLE_ANSWER)
    })
  })
}
