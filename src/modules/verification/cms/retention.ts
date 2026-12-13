import type { PayloadRequest, TaskConfig } from 'payload'

import { toConfirmedCutoff, toUnconfirmedCutoff } from '@/platform/lib'
import type { ConfirmedEmailKeeper } from '@/platform/payload/emailConfirmer'
import { RETENTION_SCHEDULE, withoutPersonalData } from '@/platform/payload/retentionJobs'

import type { ConfirmationsDeleted } from '../domain/types'
import type { ConfirmationFlowsFor } from './flows'
import { deleteConfirmations, deleteUnconfirmedBefore, findConfirmedBefore } from './store'

/**
 * Applies the owner's retention rules to the confirmed and unconfirmed addresses (#274):
 * - an address never confirmed goes 48 hours after its last link;
 * - a confirmed one goes 12 months after it was confirmed, unless a keeper still needs it (a
 *   message still kept, which means one from the last 12 months or on hold; an account).
 * A keeper that fails stops the run before anything confirmed is deleted; the next run tries
 * again.
 */
export async function deleteExpiredConfirmations(
  req: PayloadRequest,
  keepers: readonly ConfirmedEmailKeeper[],
  now = Date.now(),
): Promise<ConfirmationsDeleted> {
  const unconfirmed = await deleteUnconfirmedBefore(req, toUnconfirmedCutoff(now))

  const cutoff = toConfirmedCutoff(now)
  const candidates = await findConfirmedBefore(req, cutoff)
  if (candidates.length === 0) return { unconfirmed, confirmed: 0 }

  const emails = candidates.map(({ email }) => email)
  const kept = new Set<string>()
  for (const keeper of keepers) {
    for (const email of await keeper(emails, req)) kept.add(email)
  }
  const expired = candidates.filter(({ email }) => !kept.has(email)).map(({ id }) => id)
  // A message stored while the keepers run, after they answered, isn't seen: its sender keeps
  // that message but may be asked to confirm once more next time. Accepted on #327 (a window of
  // milliseconds in an hourly run; closing it would mean writing to the confirmation on every
  // message)
  return { unconfirmed, confirmed: await deleteConfirmations(req, expired, cutoff) }
}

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
