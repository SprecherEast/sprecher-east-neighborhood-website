import type { PayloadRequest } from 'payload'

import { parseClientIp } from '@/platform/lib'
import type { EmailConfirmer } from '@/platform/lib/emailConfirmation'

import type { ConfirmationFlowsFor } from './flows'
import { logFailure } from './logFailure'
import { withOwnTransaction } from './ownTransaction'

/**
 * The site's email confirmation (#183), for `payload.config.ts` to hand to the areas that need it
 * (decision 0008), over the flows `cms.ts` binds: the kernel's `EmailConfirmer` for one asking
 * request, which it reads only for its headers (the client IP), its Payload and its log. It never
 * throws, so a failure here never loses the message or sign-up that asked: an unknown state counts
 * as unconfirmed, and why a link wasn't sent goes to the log, never to the person and never with
 * the address. It asks for the flows of a request with a transaction of its own
 * (`withOwnTransaction`), so a failure in it can never roll back the caller's.
 */
export const emailConfirmer =
  (flowsFor: ConfirmationFlowsFor) =>
  (req: PayloadRequest): EmailConfirmer => ({
    async isConfirmed(value) {
      try {
        return await flowsFor(withOwnTransaction(req)).isConfirmed(value)
      } catch (error) {
        logFailure(req, 'Checking an email confirmation', error)
        return false
      }
    },

    async request(value) {
      try {
        const outcome = await flowsFor(withOwnTransaction(req)).request(value, {
          clientIp: parseClientIp(req.headers),
        })
        if (outcome !== 'sent' && outcome !== 'already-confirmed') {
          req.payload.logger.warn(`No confirmation email sent: ${outcome}`)
        }
      } catch (error) {
        logFailure(req, 'Requesting an email confirmation', error)
      }
    },
  })
