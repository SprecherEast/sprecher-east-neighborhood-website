import type { SlidingWindowCounter } from '@/platform/lib'
import type { EmailConfirmedListener } from '@/platform/lib/emailConfirmation'
import type { EmailSender } from '@/platform/lib/emailSender'
import type { HumanVerifier } from '@/platform/lib/humanCheck'

import { toWelcomeEmail } from '../domain/emails'
import { CONFIRMATION_LIMITS } from '../domain/limits'
import type { ConfirmationFlows, ConfirmationStore } from '../domain/ports'
import { checkLink } from '../domain/rules'
import { parseConfirmationToken } from '../domain/tokenFormat'
import type { ConfirmAttemptResult, ConfirmResult } from '../domain/types'

/** One Confirm click, as the endpoint hands it over: the token is read only when asked for. */
export type ConfirmAttempt = Parameters<ConfirmationFlows['confirmFromLink']>[0]

/**
 * What the composition root hands the use case for one request (#1892):
 * - `store` keeps the confirmations, inside the confirming request;
 * - `listeners` run once per address when it is confirmed (other areas', decision 0008);
 * - `emailSender` sends the welcome email (the kernel's Email sender port);
 * - `humanVerifier` is the robot check the Confirm button must pass (decision 0003);
 * - `tries` counts Confirm clicks per connection (one per process: tokens can't be guessed, so it
 *   only keeps one connection from hammering the database);
 * - `siteUrl` is the site's address, for the welcome email's link;
 * - `report` logs a failure that stops nothing, by its kind only.
 */
export type ConfirmFromLinkDeps = {
  store: ConfirmationStore
  listeners: readonly EmailConfirmedListener[]
  emailSender: EmailSender
  humanVerifier: HumanVerifier
  tries: Pick<SlidingWindowCounter, 'tryTake'>
  siteUrl: string
  report: (what: string, error: unknown) => void
}

/**
 * One Confirm click (#303), in this order: the tries limit for the connection, then the robot
 * check while it is on, and only then the link's token (`readToken`), so a refused click never
 * reads the request's body. `now` is the time in milliseconds, read by the caller.
 */
export async function confirmEmailFromLink(
  deps: ConfirmFromLinkDeps,
  { readToken, clientIp, humanToken }: ConfirmAttempt,
  now: number,
): Promise<ConfirmAttemptResult> {
  // Without a client IP there is no key, so the limit doesn't apply. Caddy always sets
  // X-Forwarded-For and Node listens on 127.0.0.1 only (#118), so in production every request
  // has one; the same trade-off as the contact form's limits.
  if (
    clientIp &&
    !deps.tries.tryTake(clientIp, CONFIRMATION_LIMITS.confirmAttemptsPerConnection, now)
  ) {
    return { refused: 'too-many-tries' }
  }
  if (deps.humanVerifier.isEnabled()) {
    const check = await deps.humanVerifier.verify(humanToken)
    if (!check.ok) return { refused: 'robot-check', reason: check.reason }
  }
  return followLink(deps, await readToken(), now)
}

/**
 * Follows a confirmation link. The first valid click within 24 hours confirms the address, runs
 * the listeners (each failure is reported, and doesn't stop the others or the confirmation), then
 * sends the welcome email once. A later click answers `already-confirmed`. A confirmed answer
 * carries the address (see `ConfirmResult`).
 */
async function followLink(
  { store, listeners, emailSender, siteUrl, report }: ConfirmFromLinkDeps,
  value: unknown,
  now: number,
): Promise<ConfirmResult> {
  const token = parseConfirmationToken(value)
  if (!token) return { outcome: 'invalid' }

  const record = await store.findByLinkToken(token)
  if (!record) return { outcome: 'invalid' }

  const check = checkLink(record, now)
  if (check === 'expired') return { outcome: check }
  if (check === 'already-confirmed') return { outcome: check, email: record.email }
  // The welcome is claimed by the same write, so it goes at most once and is never retried
  if (!(await store.confirmOnce(record.id, new Date(now).toISOString()))) {
    return { outcome: 'already-confirmed', email: record.email }
  }

  for (const listener of listeners) {
    try {
      await listener(record.email)
    } catch (error) {
      report('A step after confirming an email', error)
    }
  }

  try {
    await emailSender.send({ to: record.email, ...toWelcomeEmail(siteUrl) })
  } catch (error) {
    report('Sending the welcome email', error)
  }
  return { outcome: 'confirmed', email: record.email }
}
