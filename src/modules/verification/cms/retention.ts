import type { TaskConfig } from 'payload'

import { RETENTION_SCHEDULE, withoutPersonalData } from '@/platform/payload/retentionJobs'

import type { ConfirmationsDeleted } from '../domain/types'
import type { ConfirmationFlowsFor } from './flows'

/** The task's slug in Payload's jobs queue. */
export const CONFIRMATION_RETENTION_TASK = 'deleteExpiredEmailConfirmations'

/**
 * The hourly retention task for this collection, for `payload.config.ts` to register (decision
 * 0008). It applies the rules through the flows of its own request (`flowsFor`, bound in `cms.ts`
 * with the keepers the other modules bring) and logs counts only, never an address.
 */
export const confirmationRetentionTask = (
  flowsFor: ConfirmationFlowsFor,
): TaskConfig<{ input: object; output: ConfirmationsDeleted }> => ({
  slug: CONFIRMATION_RETENTION_TASK,
  label: 'Delete expired email confirmations',
  schedule: RETENTION_SCHEDULE,
  handler: async ({ req }) => {
    const deleted = await withoutPersonalData(CONFIRMATION_RETENTION_TASK, () =>
      flowsFor(req).deleteExpired(),
    )
    req.payload.logger.info(
      `Retention: deleted ${deleted.unconfirmed} unconfirmed and ${deleted.confirmed} confirmed email confirmations`,
    )
    return { output: deleted }
  },
})
