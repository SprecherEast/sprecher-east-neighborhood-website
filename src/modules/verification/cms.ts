// Payload entry, and Payload's composition root, as server.ts is Next.js's (decision 0026 §1.4,
// the owner's decision of 2026-12-12 on #1809): it binds the flows port the endpoint, the
// confirmer and the retention task call, for each request, so they know only the port. For
// payload.config.ts to call once and hand the parts to the modules that need them (decision 0008).
// Nothing here may be server-only, because the Payload CLI (migrations, seed) loads it outside
// Next.js.
import type { PayloadRequest } from 'payload'

import { SlidingWindowCounter } from '@/platform/lib'
import type { EmailSender } from '@/platform/lib/emailSender'
import { getServerSideURL } from '@/platform/lib/getURL'
import type { HumanVerifier } from '@/platform/lib/humanCheck'
import type { ConfirmedEmailKeeper, EmailConfirmedListener } from '@/platform/lib/emailConfirmation'
import { TurnstileVerifier } from '@/platform/turnstile/turnstileVerifier'

import { confirmEmailFromLink } from './application/confirmEmailFromLink'
import { deleteExpiredConfirmations } from './application/deleteExpiredConfirmations'
import { isAddressConfirmed } from './application/isAddressConfirmed'
import { requestConfirmation } from './application/requestConfirmation'
import { CONFIRMATION_LIMITS } from './domain/limits'
import { createEmailConfirmations } from './cms/emailConfirmations'
import { emailConfirmer } from './cms/emailConfirmer'
import type { ConfirmationFlowsFor } from './cms/flows'
import { logFailure } from './cms/logFailure'
import { confirmationRetentionTask } from './cms/retention'
import { verificationAdapter } from './data/adapter'

/**
 * Email verification, put together once: the `email-confirmations` collection with its confirm
 * endpoint, the confirmer other areas use (`emailConfirmerFor`, one for each asking request), and
 * the hourly retention task. The contract is the kernel's (`src/platform/lib/emailConfirmation.ts`,
 * #1903); each side is bound to a request by `payload.config.ts`, as the email sender is.
 * - `onConfirmedFor` gives the listeners that run once per address when its link is clicked,
 *   bound to the confirming request, so their work stays in its transaction (decision 0008).
 * - `keepersFor` gives the keepers asked before a confirmed address is deleted, bound to the
 *   retention task's request (#274).
 * - `emailSenderFor` sends the confirmation and welcome emails inside a request (the kernel's Email
 *   sender port).
 * - `humanVerifier` is the robot check the Confirm button must pass (#303); Turnstile by default.
 */
export function createEmailVerification({
  onConfirmedFor,
  keepersFor,
  emailSenderFor,
  humanVerifier = new TurnstileVerifier(),
}: {
  onConfirmedFor: (req: PayloadRequest) => readonly EmailConfirmedListener[]
  keepersFor: (req: PayloadRequest) => readonly ConfirmedEmailKeeper[]
  emailSenderFor: (req: PayloadRequest) => EmailSender
  humanVerifier?: HumanVerifier
}) {
  // One per process, like the form limits: the site runs as one PM2 process. Confirm clicks per
  // connection; links sent per connection and across the site.
  const tries = new SlidingWindowCounter(CONFIRMATION_LIMITS.connectionWindowMs)
  const connections = new SlidingWindowCounter(CONFIRMATION_LIMITS.connectionWindowMs)
  const siteWide = new SlidingWindowCounter(CONFIRMATION_LIMITS.siteWideWindowMs)

  /**
   * The flows of one request. Each is a use case on this area's adapter, bound to the request's
   * store (its transaction), its sender, its listeners and keepers, with failures in Payload's log.
   */
  const flowsFor: ConfirmationFlowsFor = (req) => ({
    confirmFromLink: (attempt) =>
      confirmEmailFromLink(
        {
          store: verificationAdapter.confirmationsFor(req),
          listeners: onConfirmedFor(req),
          emailSender: emailSenderFor(req),
          humanVerifier,
          tries,
          siteUrl: getServerSideURL(),
          report: (what, error) => logFailure(req, what, error),
        },
        attempt,
        Date.now(),
      ),
    // The per-connection limit keys on `from.clientIp`, which the confirmer reads from its
    // caller's request; the use case never reads a request
    request: (address, from) =>
      requestConfirmation(
        {
          store: verificationAdapter.confirmationsFor(req),
          emailSender: emailSenderFor(req),
          connections,
          siteWide,
          siteUrl: getServerSideURL(),
        },
        address,
        from,
        Date.now(),
      ),
    isConfirmed: (address) =>
      isAddressConfirmed(verificationAdapter.confirmationsFor(req), address),
    deleteExpired: () =>
      deleteExpiredConfirmations(
        verificationAdapter.confirmationsFor(req),
        keepersFor(req),
        Date.now(),
      ),
  })

  return {
    collection: createEmailConfirmations({ flowsFor }),
    emailConfirmerFor: emailConfirmer(flowsFor),
    retentionTask: confirmationRetentionTask(flowsFor),
  }
}
