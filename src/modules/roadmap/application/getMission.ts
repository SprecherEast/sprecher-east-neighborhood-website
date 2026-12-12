import { parseIssueNumber } from '../domain/paths'
import { findMission } from '../domain/plan'
import type { Plan, PlanMilestone } from '../domain/types'

type ReadPlan = () => Promise<Plan>

/** A mission the public plan lists, or `undefined` */
export async function getMission(
  readPlan: ReadPlan,
  number: number,
): Promise<PlanMilestone | undefined> {
  return findMission(await readPlan(), number)
}

/** The same, from the address segment: a malformed one answers like an unknown number */
export async function getMissionFromAddress(readPlan: ReadPlan, value: string) {
  const number = parseIssueNumber(value)
  return number === undefined ? undefined : getMission(readPlan, number)
}

/** Every mission the plan lists, for the pages to build ahead of time */
export async function listMissionNumbers(readPlan: ReadPlan): Promise<number[]> {
  return (await readPlan()).milestones.map((m) => m.number)
}
