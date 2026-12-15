import type { Endpoint } from 'payload'

import { parseClientIp } from '@/platform/lib'
import { HUMAN_CHECK_TOKEN_HEADER } from '@/platform/lib/humanCheck'

import { ROBOT_CHECK_ERROR } from '../domain/paths'
import type { ConfirmationFlowsFor } from './flows'
import { logFailure } from './logFailure'

/** Reads `{ token }` from a JSON body; anything else is no token. */
async function readToken(json: (() => Promise<unknown>) | undefined): Promise<unknown> {
  try {
    const body = json ? await json() : null
    return body && typeof body === 'object' && 'token' in body ? body.token : null
  } catch {
    return null
  }
}

/**
 * `POST /api/email-confirmations/confirm` with `{ token }` (the page's `CONFIRM_API_PATH`, which
 * `emailConfirmations.test.ts` holds to the collection's slug and this path): follows a
 * confirmation link and answers `{ outcome }`, with the `email` once it is confirmed
 * (`ConfirmResult`). A POST sent by the page's Confirm button, never the page load, because mail
 * scanners open links, and some run the page's script (#303). The button also runs the robot check
 * (decision 0003), sent in the `x-turnstile-token` header: without a valid token nothing is
 * confirmed (400). Public on purpose: the link's token is the proof of the mailbox, the robot check
 * the proof of a person.
 *
 * It reads its headers, hands them to the flows of its own request (`flowsFor`, bound in `cms.ts`)
 * with a reader for the body's token, and turns the answer into a response. The tries limit and
 * the robot check are the flow's, and it reads the body only once both pass.
 */
export const confirmEndpoint = (flowsFor: ConfirmationFlowsFor): Endpoint => ({
  path: '/confirm',
  method: 'post',
  handler: async (req) => {
    try {
      const result = await flowsFor(req).confirmFromLink({
        readToken: () => readToken(req.json?.bind(req)),
        clientIp: parseClientIp(req.headers),
        humanToken: req.headers?.get(HUMAN_CHECK_TOKEN_HEADER) ?? null,
      })
      if (!('refused' in result)) return Response.json(result)
      if (result.refused === 'too-many-tries') {
        return Response.json(
          { error: 'Too many tries. Please wait and try again.' },
          { status: 429 },
        )
      }
      // Why goes to the log (a wrong secret looks like a bot otherwise); the page gets a code
      req.payload.logger.warn(`Robot check refused an email confirmation: ${result.reason}`)
      return Response.json({ error: ROBOT_CHECK_ERROR }, { status: 400 })
    } catch (error) {
      logFailure(req, 'Confirming an email', error)
      return Response.json({ error: 'Something went wrong.' }, { status: 500 })
    }
  },
})
