import type { PayloadRequest } from 'payload'

import type { SlidingWindowCounter } from '@/platform/lib'
import { getServerSideURL } from '@/platform/lib/getURL'
import type { HumanVerifier } from '@/platform/lib/humanCheck'
import type { EmailConfirmedListener } from '@/platform/payload/emailConfirmer'

import { toWelcomeEmail } from '../domain/emails'
import { CONFIRMATION_LIMITS } from '../domain/limits'
import type { ConfirmationFlows } from '../domain/ports'
import { checkLink } from '../domain/rules'
import { hashConfirmationToken } from './token'
import { parseConfirmationToken } from '../domain/tokenFormat'
import type { ConfirmAttemptResult, ConfirmResult } from '../domain/types'
import { logFailure } from './logFailure'
import { getConfirmationByTokenHash, markConfirmed } from './store'

/** One Confirm click, as the endpoint hands it over: the token is read only when asked for. */
export type ConfirmAttempt = Parameters<ConfirmationFlows['confirmFromLink']>[0]

/**
 * What `cms.ts` hands this flow once: the listeners other areas bring, the tries counter (one per
 * process: tokens can't be guessed, so it only keeps one connection from hammering the database),
 * and the robot check the Confirm button must pass (decision 0003).
 */
export type ConfirmFlowParts = {
  listeners: readonly EmailConfirmedListener[]
  attempts: SlidingWindowCounter
  verifier: HumanVerifier
}

/**
 * One Confirm click (#303), in this order: the tries limit for the connection, then the robot
 * check while it is on, and only then the link's token (`readToken`), so a refused click never
 * reads the request's body.
 */
export async function confirmEmail(
  { readToken, clientIp, humanToken }: ConfirmAttempt,
  req: PayloadRequest,
  { listeners, attempts, verifier }: ConfirmFlowParts,
): Promise<ConfirmAttemptResult> {
  // Without a client IP there is no key, so the limit doesn't apply. Caddy always sets
  // X-Forwarded-For and Node listens on 127.0.0.1 only (#118), so in production every request
  // has one; the same trade-off as the contact form's limits.
  if (
    clientIp &&
    !attempts.tryTake(clientIp, CONFIRMATION_LIMITS.confirmAttemptsPerConnection, Date.now())
  ) {
    return { refused: 'too-many-tries' }
  }
  if (verifier.isEnabled()) {
    const check = await verifier.verify(humanToken)
    if (!check.ok) return { refused: 'robot-check', reason: check.reason }
  }
  return followLink(await readToken(), req, listeners)
}

/**
 * Follows a confirmation link. The first valid click within 24 hours confirms the address, runs
 * the listeners (each failure is logged, and doesn't stop the others or the confirmation), then
 * sends the welcome email once. A later click answers `already-confirmed`. A confirmed answer
 * carries the address (see `ConfirmResult`).
 */
async function followLink(
  value: unknown,
  req: PayloadRequest,
  listeners: readonly EmailConfirmedListener[],
): Promise<ConfirmResult> {
  const token = parseConfirmationToken(value)
  if (!token) return { outcome: 'invalid' }

  const now = Date.now()
  const record = await getConfirmationByTokenHash(req, hashConfirmationToken(token))
  if (!record) return { outcome: 'invalid' }

  const check = checkLink(record, now)
  if (check === 'expired') return { outcome: check }
  if (check === 'already-confirmed') return { outcome: check, email: record.email }
  if (!(await markConfirmed(req, record.id, new Date(now).toISOString()))) {
    return { outcome: 'already-confirmed', email: record.email }
  }

  for (const listener of listeners) {
    try {
      await listener(record.email, req)
    } catch (error) {
      logFailure(req, 'A step after confirming an email', error)
    }
  }

  try {
    await req.payload.sendEmail({ to: record.email, ...toWelcomeEmail(getServerSideURL()) })
  } catch (error) {
    logFailure(req, 'Sending the welcome email', error)
  }
  return { outcome: 'confirmed', email: record.email }
}
