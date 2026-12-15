import { afterEach, describe, expect, it, vi } from 'vitest'

import { fakeIssue, fakeMilestone, inMemoryPlanSource } from '../testing/inMemoryPlanSource'
import { loadPlan } from './getPlan'

const NOW = '2026-11-09T12:00:00.000Z'

const source = inMemoryPlanSource({
  milestones: [fakeMilestone({ number: 1 })],
  epics: [
    {
      epic: fakeIssue({ number: 10, labels: ['epic'], milestoneNumber: 1 }),
      children: [fakeIssue({ number: 11, labels: ['bug'] })],
    },
    {
      epic: fakeIssue({ number: 20, labels: ['epic', 'needs owner'], milestoneNumber: 1 }),
      children: [],
    },
  ],
})
const unreadable = inMemoryPlanSource({}, { unreadable: true })

afterEach(() => vi.restoreAllMocks())

describe('loadPlan', () => {
  it('builds the plan from what the source holds, as of the time it is given', async () => {
    const plan = await loadPlan(source, { now: NOW, ifUnreadable: 'fail' })

    expect(plan.generatedAt).toBe(NOW)
    expect(plan.milestones.map((m) => m.epics.map((e) => e.number))).toEqual([[10]])
    expect(plan.hiddenCount).toBe(1)
  })

  it('throws when told to fail, so the last good page stays up', async () => {
    await expect(loadPlan(unreadable, { now: NOW, ifUnreadable: 'fail' })).rejects.toThrow(
      'could not be read',
    )
  })

  it('gives an empty plan, and logs the failure, when told to', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})

    const plan = await loadPlan(unreadable, { now: NOW, ifUnreadable: 'empty-plan' })

    expect(plan).toEqual({ generatedAt: NOW, milestones: [], unscheduled: [], hiddenCount: 0 })
    expect(log).toHaveBeenCalled()
  })
})
