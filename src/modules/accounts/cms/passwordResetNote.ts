import type { CollectionAfterOperationHook } from 'payload'

import { PASSKEYS } from '../domain/passkeys'
import { toPasswordResetNote, type ResetNotePasskey } from '../domain/passwordResetNote'
import { SOCIAL_PROVIDERS, SOCIAL_SUBJECT_FIELDS } from '../domain/socialSignIn'
import { USERS } from '../domain/usersCollection'

/**
 * After a password reset, the account's own address gets a note listing what can still log in
 * (#1353, decision 0020). A reset ends every session but keeps a connected Google login and the
 * passkeys (the owner's choice, 2026-12-05), so this list is how the owner spots one they don't
 * recognize. It runs from Payload's own hook, after the new password is saved, so the site's reset
 * page, the REST route and `/admin` all send it. It reads through the database adapter, since the
 * subject columns are hidden from the collection's reads, and a failed note is logged and never
 * undoes the reset. It always hands Payload's result back unchanged.
 */
export const passwordResetNote: CollectionAfterOperationHook = async ({
  operation,
  req,
  result,
}) => {
  if (operation !== 'resetPassword') return result
  try {
    const id = (result as { user?: { id?: number | string } } | undefined)?.user?.id
    if (id === undefined || id === null) return result
    const account = (await req.payload.db.findOne({
      collection: USERS,
      where: { id: { equals: id } },
    })) as Record<string, unknown> | null
    const email = typeof account?.email === 'string' ? account.email : ''
    if (!account || !email) return result
    const providers = SOCIAL_PROVIDERS.filter((provider) =>
      Boolean(account[SOCIAL_SUBJECT_FIELDS[provider]]),
    )
    const { docs } = await req.payload.db.find<{ id: number; label: string; createdAt: string }>({
      collection: PASSKEYS,
      where: { account: { equals: id } },
      sort: 'createdAt',
      pagination: false,
    })
    const passkeys: ResetNotePasskey[] = docs.map((doc) => ({
      label: String(doc.label),
      addedAt: new Date(doc.createdAt),
    }))
    const { subject, text, html } = toPasswordResetNote({ at: new Date(), providers, passkeys })
    await req.payload.sendEmail({ to: email, subject, text, html })
  } catch (error) {
    // Only the error's class name: a database or mail error carries values such as an email
    req.payload.logger.error(
      `Password reset note failed (${error instanceof Error ? error.name : typeof error})`,
    )
  }
  return result
}
