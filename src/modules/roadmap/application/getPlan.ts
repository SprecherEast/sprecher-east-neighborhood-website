import { logServerFailure } from '@/platform/service'

import { buildPlan } from '../domain/plan'
import type { PlanSource } from '../domain/ports'
import type { Plan } from '../domain/types'

/** What to do when the source can't be read: pass the failure on, or give an empty plan. */
export type IfUnreadable = 'fail' | 'empty-plan'

/**
 * The public plan, as of `now` (an ISO time, so the page can say how fresh it is). With `fail`, an
 * unreadable source throws, so Next keeps the last good page and tries again at the next visit. With
 * `empty-plan`, the failure is logged and the plan is empty, so a deploy never fails because the
 * source was out of reach: the page fills in at its first visit.
 */
export async function loadPlan(
  source: PlanSource,
  { now, ifUnreadable }: { now: string; ifUnreadable: IfUnreadable },
): Promise<Plan> {
  try {
    return buildPlan({ ...(await source.read()), generatedAt: now })
  } catch (error) {
    if (ifUnreadable === 'fail') throw error
    logServerFailure('Reading the plan', error)
    return { generatedAt: now, milestones: [], unscheduled: [], hiddenCount: 0 }
  }
}
