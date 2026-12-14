import type { ItemId } from '@/platform/lib'

import type { HeldEmail } from '../domain/heldEmail'
import type { SubmissionStore } from '../domain/ports'

/**
 * Keeps a new message's emails, as the form builder made them and after the safety rules, on the
 * message instead of sending them, until its sender confirms their address (#287). A message with
 * none keeps nothing.
 */
export async function holdFormEmails(
  submissions: Pick<SubmissionStore, 'holdEmails'>,
  submission: ItemId,
  emails: HeldEmail[],
): Promise<void> {
  if (emails.length === 0) return
  await submissions.holdEmails(submission, emails)
}
