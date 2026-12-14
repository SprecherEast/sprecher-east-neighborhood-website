import type { ItemId } from '@/platform/lib'

import type { SubmissionStore } from '../domain/ports'
import { findSenderEmail, type SubmittedRow } from '../domain/senderEmail'

/**
 * Who sent a new message (#183): the value of its form's first email field that holds one plain
 * address, or null. A message to no form, or to a form that is gone, has no sender; the form's
 * own check then refuses it as usual.
 */
export async function recordSender(
  submissions: Pick<SubmissionStore, 'formFields'>,
  form: ItemId | null,
  rows: readonly SubmittedRow[],
): Promise<string | null> {
  const fields = form === null ? null : await submissions.formFields(form)
  return findSenderEmail(fields, rows)
}
