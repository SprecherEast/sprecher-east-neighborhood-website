import { describe, expect, it } from 'vitest'

import type { Plan } from '../domain/types'
import { getMissionFromAddress, listMissionNumbers } from './getMission'

const plan = {
  generatedAt: '2026-11-09T12:00:00.000Z',
  milestones: [
    { number: 3, title: 'M3', description: '', state: 'open', dueOn: null, epics: [] },
    { number: 5, title: 'M5', description: '', state: 'open', dueOn: null, epics: [] },
  ],
  unscheduled: [],
  hiddenCount: 0,
} satisfies Plan
const readPlan = async () => plan

describe('the missions a plan lists', () => {
  it('finds a listed mission from its address', async () => {
    expect((await getMissionFromAddress(readPlan, '5'))?.number).toBe(5)
  })

  it.each(['9', 'abc', '5x', '-1', ''])('answers nothing for %j', async (value) => {
    expect(await getMissionFromAddress(readPlan, value)).toBeUndefined()
  })

  it('lists every mission number', async () => {
    expect(await listMissionNumbers(readPlan)).toEqual([3, 5])
  })
})
