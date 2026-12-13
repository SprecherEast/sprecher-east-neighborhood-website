import type { TaskConfig } from 'payload'

import type { ConfirmedEmailKeeper } from '@/platform/payload/emailConfirmer'
import { RETENTION_SCHEDULE, withoutPersonalData } from '@/platform/payload/retentionJobs'

import type { ContactFlowsFor } from './flows'

/**
 * For the verification module (#274): a confirmed address stays while a message from it is still
 * kept, because it was sent in the last 12 months or is on hold. Asks the flows of the task's own
 * request (`flowsFor`, bound in `cms.ts`); `payload.config.ts` hands it over (decision 0008).
 */
export const keepSendersWithMessages =
  (flowsFor: ContactFlowsFor): ConfirmedEmailKeeper =>
  (emails, req) =>
    flowsFor(req).sendersWithMessages(emails)

/** The task's slug in Payload's jobs queue. */
export const CONTACT_RETENTION_TASK = 'deleteExpiredContactMessages'

/**
 * The hourly retention task for contact messages (#274): it applies the owner's rules at the time
 * it runs, through the flows of its own request (`flowsFor`, bound in `cms.ts`), and logs a count
 * only, never an address.
 */
export const contactRetentionTask = (
  flowsFor: ContactFlowsFor,
): TaskConfig<{ input: object; output: { deleted: number } }> => ({
  slug: CONTACT_RETENTION_TASK,
  label: 'Delete expired contact messages',
  schedule: RETENTION_SCHEDULE,
  handler: async ({ req }) => {
    const deleted = await withoutPersonalData(CONTACT_RETENTION_TASK, () =>
      flowsFor(req).deleteExpiredSubmissions(Date.now()),
    )
    req.payload.logger.info(`Retention: deleted ${deleted} contact messages`)
    return { output: { deleted } }
  },
})
