import {
  describePlanSourceContract,
  expectedIssue,
  expectedMilestone,
  type PlanSourceHarness,
} from './planSourceContract'
import { inMemoryPlanSource } from './inMemoryPlanSource'

/**
 * The in-memory fake against the plan source's contract. It holds only what it is given, so a pull
 * request is simply never put in it.
 */
const harness: PlanSourceHarness = {
  async seed({ milestones = [], epics = [] }) {
    return inMemoryPlanSource({
      milestones: milestones.map(expectedMilestone),
      epics: epics
        .filter(({ epic }) => !epic.pullRequest)
        .map(({ epic, children = [] }) => ({
          epic: expectedIssue(epic),
          children: children.filter((c) => !c.pullRequest).map(expectedIssue),
        })),
    })
  },
  async unreadable() {
    return inMemoryPlanSource({}, { unreadable: true })
  },
}

describePlanSourceContract('the in-memory fake', async () => harness)
