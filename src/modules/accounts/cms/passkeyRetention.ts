import type { TaskConfig } from 'payload'

import { RETENTION_SCHEDULE, withoutPersonalData } from '@/platform/payload/retentionJobs'

import type { AccountFlowsFor } from './flows'

/** The task's slug in Payload's jobs queue. */
export const PASSKEY_CHALLENGE_RETENTION_TASK = 'deleteExpiredPasskeyChallenges'

/**
 * The hourly retention task for the passkey challenges, for `payload.config.ts` (#1313, decision
 * 0021). A challenge lives minutes, and a used one expires soon after, so expired-only is enough:
 * the flows of the task's own request (`flowsFor`, bound in `cms.ts`, #1902) delete the challenges
 * past their expiry when it runs and say how many; nothing else is touched, and a challenge still
 * open stays. It logs a count only.
 */
export const passkeyChallengeRetentionTask = (
  flowsFor: AccountFlowsFor<'deleteExpiredChallenges'>,
): TaskConfig<{ input: object; output: { deleted: number } }> => ({
  slug: PASSKEY_CHALLENGE_RETENTION_TASK,
  label: 'Delete expired passkey challenges',
  schedule: RETENTION_SCHEDULE,
  handler: async ({ req }) => {
    const deleted = await withoutPersonalData(PASSKEY_CHALLENGE_RETENTION_TASK, () =>
      flowsFor(req).deleteExpiredChallenges(new Date()),
    )
    req.payload.logger.info(`Retention: deleted ${deleted} expired passkey challenges`)
    return { output: { deleted } }
  },
})
