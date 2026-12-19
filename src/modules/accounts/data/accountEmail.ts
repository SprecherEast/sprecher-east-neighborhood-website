import type { OutgoingEmail } from '@/platform/lib'

import { USERS } from '../domain/usersCollection'
import { sitePayload } from './sitePayload'

/**
 * Sends a note to an account's own address through Payload's email adapter (the same sender as
 * its verification and reset emails). Throws when sending fails: the caller decides that a
 * failed note is logged and never undoes what the note is about.
 */
export async function sendEmailToAccount(to: string, email: OutgoingEmail): Promise<void> {
  const payload = await sitePayload()
  await payload.sendEmail({ to, subject: email.subject, text: email.text, html: email.html })
}

/**
 * The account's own address, as stored, or null for no such account or one with none: where its
 * notes go (#1901). Read through the database adapter, as Payload's own auth reads accounts, so no
 * access rule of the collection's stands between a note and its account.
 */
export async function emailOfAccount(id: number): Promise<string | null> {
  const payload = await sitePayload()
  const row = (await payload.db.findOne({
    collection: USERS,
    where: { id: { equals: id } },
  })) as { email?: string | null } | null
  return row?.email || null
}
