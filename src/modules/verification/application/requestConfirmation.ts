import { parseEmailAddress, type SlidingWindowCounter } from '@/platform/lib'
import type { EmailSender } from '@/platform/lib/emailSender'

import { toConfirmationEmail, toConfirmationLink } from '../domain/emails'
import { CONFIRMATION_LIMITS } from '../domain/limits'
import type { ConfirmationFlows, ConfirmationStore, NewLink } from '../domain/ports'
import { checkAddressLimit, toTokenExpiry } from '../domain/rules'
import type { RequestOutcome } from '../domain/types'

/** Who asks, as the confirmer hands it over: the client IP, `null` when the request has none. */
export type RequestFrom = Parameters<ConfirmationFlows['request']>[1]

/**
 * What the composition root hands the use case for one request (#1894):
 * - `store` keeps the confirmations, inside the asking request;
 * - `emailSender` sends the confirmation email (the kernel's Email sender port);
 * - `connections` counts links per connection and `siteWide` links across the site: in memory, one
 *   per process, like the form limits (the site runs as one PM2 process);
 * - `siteUrl` is the site's address, for the link.
 */
export type RequestConfirmationDeps = {
  store: ConfirmationStore
  emailSender: EmailSender
  connections: Pick<SlidingWindowCounter, 'tryTake'>
  siteWide: Pick<SlidingWindowCounter, 'tryTake'>
  siteUrl: string
}

/** The one key of the site-wide counter. */
const SITE_WIDE = 'site'

/**
 * Sends a confirmation link to an address someone typed, within the limits, and says what
 * happened (for logs; the person always gets the same answer). In this order: the address, its
 * record (a confirmed one gets no new link), the per-address limit, the per-connection limit
 * (keyed on `from.clientIp`, skipped without one), the site-wide limit; then the record is saved
 * with the new link before the email goes out. A failed send throws, and the address can ask
 * again. `now` is the time in milliseconds, read by the caller. Records past their keep time are
 * deleted by the retention task (#274), not here.
 */
export async function requestConfirmation(
  deps: RequestConfirmationDeps,
  value: unknown,
  from: RequestFrom,
  now: number,
): Promise<RequestOutcome> {
  const address = parseEmailAddress(value)
  if (!address) return 'invalid-address'

  const existing = await deps.store.findByAddress(address)
  if (existing?.confirmedAt) return 'already-confirmed'

  const addressCheck = checkAddressLimit(existing, now)
  if (!addressCheck.ok) return 'address-limit'
  const ip = from.clientIp
  if (ip && !deps.connections.tryTake(ip, CONFIRMATION_LIMITS.perConnection, now)) {
    return 'connection-limit'
  }
  if (!deps.siteWide.tryTake(SITE_WIDE, CONFIRMATION_LIMITS.siteWide, now)) return 'site-limit'

  const link: NewLink = {
    sendCount: addressCheck.sendCount,
    sendWindowStart: addressCheck.sendWindowStart,
    expiresAt: toTokenExpiry(now),
    sentAt: new Date(now).toISOString(),
  }
  // A new link replaces the old one, so only the newest works
  const token = existing
    ? await deps.store.replaceLink(existing.id, link)
    : await deps.store.startWithLink(address, link)

  await deps.emailSender.send({
    to: address,
    ...toConfirmationEmail(toConfirmationLink(deps.siteUrl, token)),
  })
  return 'sent'
}
