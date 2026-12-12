import { findPlanIssue } from '../domain/plan'
import { parseIssueNumber } from '../domain/paths'
import type { Plan, PlanEpic, PlanIssue } from '../domain/types'

type ReadPlan = () => Promise<Plan>

/** An epic or issue the public plan shows, or `undefined`: screened ones answer like unknown ones */
export async function getPlanIssue(
  readPlan: ReadPlan,
  number: number,
): Promise<PlanIssue | PlanEpic | undefined> {
  return findPlanIssue(await readPlan(), number)
}

/** The same, from the address segment: a malformed one answers like an unknown number */
export async function getPlanIssueFromAddress(readPlan: ReadPlan, value: string) {
  const number = parseIssueNumber(value)
  return number === undefined ? undefined : getPlanIssue(readPlan, number)
}

/** Every number the plan shows, for the pages to build ahead of time */
export async function listPlanIssueNumbers(readPlan: ReadPlan): Promise<number[]> {
  const plan = await readPlan()
  const epics = [...plan.milestones.flatMap((m) => m.epics), ...plan.unscheduled]
  return epics.flatMap((epic) => [epic.number, ...epic.children.map((c) => c.number)])
}
