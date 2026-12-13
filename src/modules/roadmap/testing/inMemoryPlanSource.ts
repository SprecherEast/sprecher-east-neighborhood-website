import type { PlanSource } from '../domain/ports'
import type { RawEpic, RawIssue, RawMilestone } from '../domain/types'

/**
 * An in-memory plan source, for tests of the use cases: it holds a plan and gives it back, or
 * rejects when told it is unreachable. The contract tests (`planSourceContract.ts`) hold it to the
 * real source's behavior.
 */

/** An issue with every field a test doesn't care about left at a plain value. */
export function fakeIssue(fields: Pick<RawIssue, 'number'> & Partial<RawIssue>): RawIssue {
  return {
    title: `Issue ${fields.number}`,
    body: '',
    state: 'open',
    createdAt: '2026-11-02T08:00:00Z',
    closedAt: null,
    updatedAt: '2026-11-10T09:00:00Z',
    labels: [],
    milestoneNumber: null,
    url: `https://github.com/o/r/issues/${fields.number}`,
    ...fields,
  }
}

/** A milestone with every field a test doesn't care about left at a plain value. */
export function fakeMilestone(
  fields: Pick<RawMilestone, 'number'> & Partial<RawMilestone>,
): RawMilestone {
  return {
    title: `Milestone ${fields.number}`,
    description: '',
    state: 'open',
    dueOn: null,
    ...fields,
  }
}

export type FakePlan = { milestones?: RawMilestone[]; epics?: RawEpic[] }

/** A source holding `plan`; with `unreadable`, one whose reads reject. */
export function inMemoryPlanSource(
  { milestones = [], epics = [] }: FakePlan = {},
  { unreadable = false }: { unreadable?: boolean } = {},
): PlanSource {
  return {
    async read() {
      if (unreadable) throw new Error('The plan source could not be read')
      return { milestones, epics }
    },
  }
}
