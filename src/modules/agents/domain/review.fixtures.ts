import { ROUTINE } from './publishRule.fixtures'
import { REVIEW_STAGES } from './review'

/** A complete routine review: the publish rule's judgment with the four review stages, each once. */
export const REVIEWED = {
  ...ROUTINE,
  stages: REVIEW_STAGES.map((stage) => ({
    stage,
    verdict: 'routine',
    reason: `The ${stage} check found nothing to hold.`,
  })),
}
