import type {
  CollectionAfterChangeHook,
  CollectionBeforeChangeHook,
  Field,
  PayloadRequest,
} from 'payload'

import type { EmailConfirmedListener, EmailConfirmer } from '@/platform/lib/emailConfirmation'
import { isAdminFieldAccess, serverOnlyFieldAccess } from '@/platform/payload/roles'
import { toItemId } from '@/platform/payload/storedId'

import type { SubmittedRow } from '../domain/senderEmail'
import type { ContactFlowsFor } from './flows'
import { takeHeldEmails } from './heldEmails'
import { takeEmailToAddress } from './rateLimits'

/**
 * Set by the server only, from the submission and the email confirmation (#183). Only admins
 * read them: the answer to a visitor's own submission would otherwise say whether the address
 * they typed is confirmed.
 */
export const senderEmailFields: Field[] = [
  {
    // Text, not `email`: Payload's email check is stricter than the form's (it refuses
    // "josé@example.com" or "ana@example.c"), and a refused field would refuse the whole message,
    // which must always reach the owner (#183). `findSenderEmail` already keeps it to one address.
    name: 'senderEmail',
    type: 'text',
    index: true,
    access: { read: isAdminFieldAccess },
    admin: { readOnly: true, position: 'sidebar', description: 'From the form’s email field.' },
  },
  {
    name: 'emailConfirmed',
    type: 'checkbox',
    defaultValue: false,
    access: { read: isAdminFieldAccess },
    admin: {
      readOnly: true,
      position: 'sidebar',
      description: 'Ticked once the sender clicks the confirmation link we email them.',
    },
  },
  {
    // The message's emails, kept until the sender confirms their address, then sent (#287).
    // Server-only. `hidden` only hides it from reads, so writes are refused too: a visitor's own
    // value would otherwise be sent as written once they confirm. The server writes it through the
    // database adapter, and `recordSenderEmail` clears anything sent with a new submission.
    name: 'heldEmails',
    type: 'json',
    hidden: true,
    access: serverOnlyFieldAccess,
  },
]

/**
 * A hook that records who sent a new submission and whether that address is already confirmed.
 * It always overwrites both fields, and clears the held emails, so a visitor can't send any of
 * them. Runs after the safeguards. The address comes from the form's own fields, through the flows
 * of the hook's own request (`flowsFor`, bound in `cms.ts`); the answer comes from the confirmer
 * for that request (`confirmerFor`, which `payload.config.ts` hands in).
 */
export const recordSenderEmail =
  (
    confirmerFor: (req: PayloadRequest) => EmailConfirmer,
    flowsFor: ContactFlowsFor,
  ): CollectionBeforeChangeHook =>
  async ({ data, operation, req }) => {
    if (operation !== 'create') return data
    const formId = typeof data.form === 'object' && data.form !== null ? data.form.id : data.form
    const senderEmail = await flowsFor(req).recordSender(
      formId ? toItemId(formId) : null,
      data.submissionData as SubmittedRow[],
    )
    return {
      ...data,
      senderEmail,
      emailConfirmed: senderEmail ? await confirmerFor(req).isConfirmed(senderEmail) : false,
      // Only the form's own email step fills this in, after the safety rules (#287)
      heldEmails: null,
    }
  }

/**
 * A hook that asks the sender of a new submission to confirm their address, unless it already
 * is. Runs after the form builder's email step, which left the message's emails in the context
 * instead of sending them: it holds them on the submission first, for the confirmation to send
 * (#287). The request counts toward the per-address limit (#1663): past it only the request is
 * skipped, the emails are still held, and an earlier link releases them. Never throws, so the
 * submission is kept.
 * Reads `data` (what `recordSenderEmail` set), not `doc`: a visitor's `doc` has been read with
 * their access, which hides both fields.
 */
export const requestSenderConfirmation =
  (
    confirmerFor: (req: PayloadRequest) => EmailConfirmer,
    flowsFor: ContactFlowsFor,
  ): CollectionAfterChangeHook =>
  async ({ data, doc, operation, req }) => {
    if (operation === 'create' && typeof data.senderEmail === 'string' && !data.emailConfirmed) {
      await flowsFor(req)
        .holdFormEmails(toItemId(doc.id), takeHeldEmails(req.context))
        .catch((error: unknown) =>
          req.payload.logger.error(
            `Form emails of submission ${doc.id} could not be held for confirmation (${error instanceof Error ? error.name : 'error'})`,
          ),
        )
      if (takeEmailToAddress(data.senderEmail, req)) {
        await confirmerFor(req).request(data.senderEmail)
      }
    }
    return doc
  }

/**
 * When an address is confirmed, sends the emails its messages were holding (#287), then marks
 * those messages as confirmed: the kernel's `EmailConfirmedListener` for the confirming request,
 * whose flows it uses, so its writes stay in that request's transaction.
 */
export const markSubmissionsConfirmed =
  (flowsFor: ContactFlowsFor) =>
  (req: PayloadRequest): EmailConfirmedListener =>
  (address) =>
    flowsFor(req).confirmSender(address)
