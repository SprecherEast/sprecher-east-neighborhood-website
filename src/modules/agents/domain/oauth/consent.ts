import { OAUTH_LIFETIMES } from './constants'

/** What the admin is asked to approve: exactly the validated authorization request. */
export type ConsentRequest = {
  clientId: string
  redirectUri: string
  state: string
  codeChallenge: string
  resource: string
  scope: string
}

/*
 * The ticket the consent page carries to the button that approves (CSRF defence, #1501). It binds
 * the admin's account, the whole request shown on the page and an expiry, so a forged or stale
 * request, a changed request or another admin's ticket cannot be approved. It is no substitute for
 * the admin's own session, which the approval checks again. This file holds what a ticket binds
 * and when it expires; the signing and the site's secret are the adapter's (`ConsentTickets`,
 * `data/oauth/consentTickets.ts`, #1927).
 */

const SEPARATOR = '.'
const EXPIRY = /^\d{1,12}$/

const seconds = (at: Date): number => Math.floor(at.getTime() / 1000)

/** When a ticket issued at `now` stops being accepted, in whole seconds since the epoch. */
export const consentExpiry = (now: Date): number => seconds(now) + OAUTH_LIFETIMES.consentSeconds

/**
 * The exact text a ticket signs. JSON of an array keeps field boundaries unambiguous, which one
 * field per line alone would not. `adminId` is the admin as the signer names them: the adapter
 * passes the store's own whole-number id, so the text is byte for byte what it was before ids
 * became text (#1925) and tickets already handed out keep verifying.
 */
export const consentText = (request: ConsentRequest, adminId: number, expires: number): string =>
  JSON.stringify([
    'consent-v1',
    adminId,
    expires,
    request.clientId,
    request.redirectUri,
    request.state,
    request.codeChallenge,
    request.resource,
    request.scope,
  ])

/** The ticket that carries `signature`: its expiry first, so the reader can refuse a stale one. */
export const consentTicket = (expires: number, signature: string): string =>
  `${expires}${SEPARATOR}${signature}`

/**
 * The expiry and signature `ticket` carries, or `null` when it is not a ticket (not exactly two
 * parts, an expiry that is not plain digits) or has expired at `now`, the exact moment included.
 * Whether the signature is right is the signer's to check.
 */
export function readTicket(
  ticket: string,
  now: Date,
): { expires: number; signature: string } | null {
  const [expiry, signature, ...rest] = ticket.split(SEPARATOR)
  if (expiry === undefined || signature === undefined || rest.length > 0) return null
  if (!EXPIRY.test(expiry)) return null
  const expires = Number(expiry)
  if (expires <= seconds(now)) return null
  return { expires, signature }
}
