import type { TaskConfig } from 'payload'

import { RETENTION_SCHEDULE, withoutPersonalData } from '@/platform/payload/retentionJobs'

import type { AccountFlowsFor } from './flows'

/** The task's slug in Payload's jobs queue. */
export const SOCIAL_LINK_RETENTION_TASK = 'deleteExpiredSocialLinkRequests'

/**
 * The hourly retention task for the pending Google links, for `payload.config.ts` (#1338): the
 * flows of the task's own request (`flowsFor`, bound in `cms.ts`, #1902) delete the links past
 * their expiry when it runs and say how many. It logs a count only.
 */
export const socialLinkRetentionTask = (
  flowsFor: AccountFlowsFor<'deleteExpiredLinkRequests'>,
): TaskConfig<{ input: object; output: { deleted: number } }> => ({
  slug: SOCIAL_LINK_RETENTION_TASK,
  label: 'Delete expired pending Google links',
  schedule: RETENTION_SCHEDULE,
  handler: async ({ req }) => {
    const deleted = await withoutPersonalData(SOCIAL_LINK_RETENTION_TASK, () =>
      flowsFor(req).deleteExpiredLinkRequests(new Date()),
    )
    req.payload.logger.info(`Retention: deleted ${deleted} expired pending Google links`)
    return { output: { deleted } }
  },
})
