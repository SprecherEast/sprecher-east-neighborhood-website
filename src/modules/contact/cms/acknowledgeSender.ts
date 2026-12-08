import type { CollectionAfterChangeHook, PayloadRequest } from 'payload'

import type { EmailSender } from '@/platform/lib/emailSender'
import { getServerSideURL } from '@/platform/lib/getURL'

import { toAcknowledgmentEmail } from '../domain/acknowledgment'
import { capFormEmails, takeEmailToAddress } from './rateLimits'

/**
 * A hook that tells a sender whose address is already confirmed that their message arrived
 * (#274). It runs after the form builder's email step, which has just sent the message on to its
 * recipients. An unconfirmed sender gets nothing here: their message waits, and the welcome email
 * that follows their click says it arrived. The email counts toward the per-address limit first
 * (#1663), then the site-wide hourly cap, so a flood of one address can't use up the cap; past
 * either it is skipped. A failed send is logged and the message stays stored. Never throws.
 * Reads `data` (what `recordSenderEmail` set), not `doc`, as `requestSenderConfirmation` does.
 * Sends through the email sender port (#1808); `formBuilder.ts` says which sender serves a request.
 */
export const acknowledgeConfirmedSender =
  (senderFor: (req: PayloadRequest) => EmailSender): CollectionAfterChangeHook =>
  async ({ data, doc, operation, req }) => {
    const to = data.senderEmail
    if (operation !== 'create' || data.emailConfirmed !== true || typeof to !== 'string' || !to) {
      return doc
    }
    if (!takeEmailToAddress(to, req)) return doc
    const [email] = capFormEmails(
      [{ to, ...toAcknowledgmentEmail(getServerSideURL()) }],
      req.payload.logger,
    )
    if (!email) return doc
    try {
      await senderFor(req).send(email)
    } catch (error) {
      req.payload.logger.error(
        `Acknowledgment of form submission ${doc.id} could not be sent (${error instanceof Error ? error.name : 'error'})`,
      )
    }
    return doc
  }
