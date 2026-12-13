import type { PayloadRequest, Where } from 'payload'

import { toItemId, toStoredId } from '@/platform/payload/storedId'

import type { HeldEmail } from '../domain/heldEmail'
import type { FormEmailSender, SubmissionStore } from '../domain/ports'
import { FORM_SUBMISSIONS } from '../domain/senderEmail'
import { readFormEmailSettings, readFormFields } from './forms'
import { retentionStoreFor } from './retention'

/*
 * Contact forms' storage port on Payload (decision 0026 §3.2, #1882, #1883): the queries the hooks
 * and the retention task ran before, inside their own request, so every read and write stays in its
 * transaction; the retention queries are in `retention.ts`. No
 * `server-only` guard: `cms.ts` binds these for `payload.config.ts`, which the Payload command line
 * loads outside Next.js.
 */

/** A sender's messages not yet confirmed. */
const waitingFrom = (senderEmail: string): Where => ({
  and: [{ senderEmail: { equals: senderEmail } }, { emailConfirmed: { not_equals: true } }],
})

/** The held emails stored on a message, as they were stored; anything else is none. */
const toHeldEmails = (value: unknown): HeldEmail[] =>
  Array.isArray(value) ? (value as HeldEmail[]) : []

/**
 * Writes a message's held emails with `db.updateOne`: this server-only field needs no hooks or
 * access check, and a message just created has none to run.
 */
async function writeHeldEmails(
  req: PayloadRequest,
  submission: string,
  heldEmails: HeldEmail[] | null,
): Promise<void> {
  const id = toStoredId(submission)
  if (id === null) return
  await req.payload.db.updateOne({
    collection: FORM_SUBMISSIONS,
    id,
    data: { heldEmails },
    req,
    returning: false,
  })
}

/** The store of one request. */
export const submissionStoreFor = (req: PayloadRequest): SubmissionStore => ({
  formEmailSettings: (form) => readFormEmailSettings(req, form),
  formFields: (form) => readFormFields(req, form),
  holdEmails: (submission, emails) => writeHeldEmails(req, submission, emails),
  async waitingFor(senderEmail) {
    const { docs } = await req.payload.find({
      collection: FORM_SUBMISSIONS,
      where: waitingFrom(senderEmail),
      depth: 0,
      pagination: false,
      // Submissions are admin-only, and the held emails are a server-only field
      overrideAccess: true,
      showHiddenFields: true,
      req,
    })
    return docs.map((doc) => ({ id: toItemId(doc.id), heldEmails: toHeldEmails(doc.heldEmails) }))
  },
  clearHeldEmails: (submission) => writeHeldEmails(req, submission, null),
  async markConfirmed(senderEmail) {
    await req.payload.update({
      collection: FORM_SUBMISSIONS,
      where: waitingFrom(senderEmail),
      data: { emailConfirmed: true },
      depth: 0,
      // Submissions are admin-only; the person confirming isn't signed in
      overrideAccess: true,
      req,
    })
  },
  ...retentionStoreFor(req),
})

/** Sends a message's own emails through Payload's configured transport, headers unchanged. */
export const formEmailSenderFor = (req: PayloadRequest): FormEmailSender => ({
  async send(email) {
    await req.payload.sendEmail(email)
  },
})
