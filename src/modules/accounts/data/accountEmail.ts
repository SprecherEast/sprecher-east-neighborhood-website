import type { PayloadRequest } from 'payload'

import type { OutgoingEmail } from '@/platform/lib'

import { USERS } from '../domain/usersCollection'
import { payloadFor } from './sitePayload'

/**
 * Sends a note to an account's own address through Payload's email adapter (the same sender as
 * its verification and reset emails), a CMS hook's through its own request's Payload (`req`).
 * Throws when sending fails: the caller decides that a failed note is logged and never undoes
 * what the note is about.
 */
export async function sendEmailToAccount(
  to: string,
  email: OutgoingEmail,
  req?: PayloadRequest,
): Promise<void> {
  const payload = await payloadFor(req)
  await payload.sendEmail({ to, subject: email.subject, text: email.text, html: email.html })
}

/**
 * The account's own address, as stored, or null for no such account or one with none: where its
 * notes go (#1901). Read through the database adapter, as Payload's own auth reads accounts, so no
 * access rule of the collection's stands between a note and its account; a CMS hook's inside its
 * own request (`req`).
 */
export async function emailOfAccount(id: number, req?: PayloadRequest): Promise<string | null> {
  const payload = await payloadFor(req)
  const row = (await payload.db.findOne({
    collection: USERS,
    where: { id: { equals: id } },
    req,
  })) as { email?: string | null } | null
  return row?.email || null
}
