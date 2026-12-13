import { toConfirmedCutoff } from '@/platform/lib'

import type { SubmissionStore } from '../domain/ports'
import { needsRecentSenders, toExpiredSubmissionIds } from '../domain/retention'

/** What deleting old messages reads and deletes. */
type RetentionStore = Pick<
  SubmissionStore,
  'oldEnoughToDelete' | 'formsAskingForEmail' | 'sendersSince' | 'deleteStillExpired'
>

/**
 * Applies the owner's retention rules to the stored messages at `now` (#274), and says how many
 * went. The store gives the messages a window has passed; the rules (`domain/retention.ts`) decide,
 * reading the forms only when an unconfirmed message has no address, and the recent senders only
 * when a confirmed sender's message is old enough. The delete checks hold and confirmation again,
 * so one set meanwhile keeps the message.
 */
export async function deleteExpiredSubmissions(
  submissions: RetentionStore,
  now: number,
): Promise<number> {
  const candidates = await submissions.oldEnoughToDelete(now)
  if (candidates.length === 0) return 0
  // A message without an address that isn't confirmed: does its form ask for one?
  const formsAskingForEmail = candidates.some((c) => !c.senderEmail && c.emailConfirmed !== true)
    ? await submissions.formsAskingForEmail()
    : new Set<string>()
  const recentSenders = needsRecentSenders(candidates, now)
    ? await submissions.sendersSince(toConfirmedCutoff(now))
    : new Set<string>()
  const expired = toExpiredSubmissionIds(candidates, { formsAskingForEmail, recentSenders }, now)
  if (expired.length === 0) return 0
  return submissions.deleteStillExpired(expired, now)
}
