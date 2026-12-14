import { APIError, type CollectionBeforeChangeHook, type PayloadRequest } from 'payload'

import { parseClientIp, parseEmailAddress, SlidingWindowCounter } from '@/platform/lib'
import { sha256Hex } from '@/platform/payload/sha256'
import { hasAdminOrEditor } from '@/platform/payload/roles'

import { RATE_LIMITS } from '../domain/rateLimits'

// In memory: the site runs as one PM2 process.
const submissions = new SlidingWindowCounter(RATE_LIMITS.windowMs, RATE_LIMITS.trackedConnections)
const formEmails = new SlidingWindowCounter(RATE_LIMITS.windowMs)
const SITE_WIDE = 'site'
let capLoggedAt = 0
// Keyed by a hash of the address, never the address itself
const emailsToAddress = new SlidingWindowCounter(
  RATE_LIMITS.addressWindowMs,
  RATE_LIMITS.trackedAddresses,
)
const addressLimitLogged = new SlidingWindowCounter(
  RATE_LIMITS.addressWindowMs,
  RATE_LIMITS.trackedAddresses,
)

/**
 * A hook that gives anonymous visitors a few submissions per hour per connection (client IP),
 * then answers 429. Admins and editors are never limited; without a known IP it doesn't apply.
 */
export const rateLimitSubmissions: CollectionBeforeChangeHook = ({ data, operation, req }) => {
  if (operation !== 'create') return data
  if (hasAdminOrEditor(req.user)) return data

  const ip = parseClientIp(req.headers)
  if (!ip) return data

  if (!submissions.tryTake(ip, RATE_LIMITS.submissionsPerConnection, Date.now())) {
    throw new APIError(
      'Too many messages from your connection. Please try again later.',
      429,
      null,
      true,
    )
  }

  return data
}

/** Applies the site-wide hourly email cap to the emails a submission is about to send. */
export const capFormEmails = <T>(emails: T[], logger: { warn: (msg: string) => void }): T[] => {
  const now = Date.now()
  const room = formEmails.room(SITE_WIDE, RATE_LIMITS.emailsSiteWide, now)
  if (emails.length > room) {
    // One log line per window, not one per request
    if (now - capLoggedAt >= RATE_LIMITS.windowMs) {
      logger.warn('Form emails hit the site-wide hourly limit; submissions are still stored')
      capLoggedAt = now
    }
  }
  const allowed = emails.slice(0, room)
  formEmails.record(SITE_WIDE, now, allowed.length)
  return allowed
}

/**
 * The per-address count's key: the address as the site stores it, without a `+tag` in its local
 * part, so the aliases of one inbox share a count (dropping a tag only merges counts, so it never
 * lets more mail through), then hashed, so the address itself is never kept.
 * #1667 moves this key into the shared platform layer and applies it to the confirmation-link
 * limit.
 */
const addressKey = (address: string): string => {
  const base = parseEmailAddress(address) ?? address
  const at = base.lastIndexOf('@')
  if (at < 0) return sha256Hex(base)
  const local = base.slice(0, at).split('+')[0] ?? ''
  return sha256Hex(`${local}${base.slice(at)}`)
}

/**
 * Counts one form email (the confirmation request or the thank-you) to `address` and answers
 * true, or answers false when the address already had its share in the window (#1663). The
 * caller then skips only that email, which still goes to the address as typed when allowed: the
 * submission is kept and the visitor's answer is the same. Logs one line per address and window,
 * without the address.
 */
export const takeEmailToAddress = (
  address: string,
  req: Pick<PayloadRequest, 'payload'>,
): boolean => {
  const now = Date.now()
  const key = addressKey(address)
  if (emailsToAddress.tryTake(key, RATE_LIMITS.emailsPerAddress, now)) return true
  if (addressLimitLogged.tryTake(key, 1, now)) {
    req.payload.logger.warn(
      'Form emails to one address hit its limit; the email was skipped and the submission is still stored',
    )
  }
  return false
}
