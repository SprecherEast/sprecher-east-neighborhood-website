// Payload entry, and Payload's composition root, as server.ts is Next.js's (decision 0026 §1.4,
// the owner's decision of 2026-12-12 on #1809): it binds the flows port the endpoint, the
// confirmer and the retention task call, for each request, so they know only the port. For
// payload.config.ts to call once and hand the parts to the modules that need them (decision 0008).
// Nothing here may be server-only, because the Payload CLI (migrations, seed) loads it outside
// Next.js.
import { SlidingWindowCounter } from '@/platform/lib'
import type { HumanVerifier } from '@/platform/lib/humanCheck'
import type {
  ConfirmedEmailKeeper,
  EmailConfirmedListener,
} from '@/platform/payload/emailConfirmer'
import { TurnstileVerifier } from '@/platform/turnstile/turnstileVerifier'

import { CONFIRMATION_LIMITS } from './domain/limits'
import { confirmEmail } from './cms/confirmEmail'
import { createEmailConfirmations } from './cms/emailConfirmations'
import { emailConfirmer } from './cms/emailConfirmer'
import type { ConfirmationFlowsFor } from './cms/flows'
import { isAddressConfirmed, requestConfirmation } from './cms/requestConfirmation'
import { confirmationRetentionTask, deleteExpiredConfirmations } from './cms/retention'

/**
 * Email verification, put together once: the `email-confirmations` collection with its confirm
 * endpoint, the confirmer other modules use, and the hourly retention task.
 * - `onConfirmed` runs once per address when its link is clicked (decision 0008).
 * - `keepers` are asked before a confirmed address is deleted (#274).
 * - `humanVerifier` is the robot check the Confirm button must pass (#303); Turnstile by default.
 */
export function createEmailVerification({
  onConfirmed,
  keepers,
  humanVerifier = new TurnstileVerifier(),
}: {
  onConfirmed: readonly EmailConfirmedListener[]
  keepers: readonly ConfirmedEmailKeeper[]
  humanVerifier?: HumanVerifier
}) {
  // One per process, like the other limits: the site runs as one PM2 process
  const attempts = new SlidingWindowCounter(CONFIRMATION_LIMITS.connectionWindowMs)

  /** The flows of one request, bound to today's flow functions in `cms/` (#1885 moves them). */
  const flowsFor: ConfirmationFlowsFor = (req) => ({
    confirmFromLink: (attempt) =>
      confirmEmail(attempt, req, { listeners: onConfirmed, attempts, verifier: humanVerifier }),
    // The flow still reads the client IP from the request until it moves (#1894)
    request: (address) => requestConfirmation(address, req),
    isConfirmed: (address) => isAddressConfirmed(address, req),
    deleteExpired: () => deleteExpiredConfirmations(req, keepers),
  })

  return {
    collection: createEmailConfirmations({ flowsFor }),
    emailConfirmer: emailConfirmer(flowsFor),
    retentionTask: confirmationRetentionTask(flowsFor),
  }
}
