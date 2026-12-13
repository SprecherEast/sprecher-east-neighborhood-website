import { describe, expect, it } from 'vitest'

import { buildPlan } from '../domain/plan'
import { fakeIssue, fakeMilestone } from '../testing/inMemoryPlanSource'
import { getPlanIssueFromAddress, listPlanIssueNumbers } from './getPlanIssue'

const plan = buildPlan({
  generatedAt: '2026-11-09T12:00:00.000Z',
  milestones: [fakeMilestone({ number: 1 })],
  epics: [
    {
      epic: fakeIssue({ number: 10, labels: ['epic'], milestoneNumber: 1 }),
      children: [fakeIssue({ number: 11 }), fakeIssue({ number: 12, labels: ['needs owner'] })],
    },
    { epic: fakeIssue({ number: 20, labels: ['epic', 'needs owner'] }), children: [] },
  ],
})
const readPlan = async () => plan

describe('the issues a plan shows', () => {
  it.each([
    ['an epic', '10', 10],
    ['a sub-issue', '11', 11],
  ])('finds %s from its address', async (_name, value, number) => {
    expect((await getPlanIssueFromAddress(readPlan, value))?.number).toBe(number)
  })

  it.each([
    ['a screened sub-issue', '12'],
    ['a screened epic', '20'],
    ['an unknown number', '99'],
    ['a malformed one', '1e1'],
  ])('answers nothing for %s', async (_name, value) => {
    expect(await getPlanIssueFromAddress(readPlan, value)).toBeUndefined()
  })

  it('lists the number of every epic and sub-issue it shows', async () => {
    expect(await listPlanIssueNumbers(readPlan)).toEqual([10, 11])
  })
})
