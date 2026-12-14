import { describe, expect, it } from 'vitest'

import { OAUTH_LIFETIMES } from '../../domain/oauth/constants'
import type { ConsentRequest } from '../../domain/oauth/consent'
import { describeConsentTicketsContract } from '../../testing/consentTicketsContract'
import { signedConsentTickets } from './consentTickets'

/*
 * The consent tickets signed with the site's secret (#1501, #1925, #1927): an HMAC-SHA256 of the
 * consent text, compared in constant time. The same contract as the fake, then what only signing
 * can show: a ticket made before the signing moved here still verifies, and a tampered signature,
 * another secret or a stretched expiry is refused.
 */

const SECRET = 'site-secret-for-tests'
const NOW = new Date('2026-11-26T12:00:00Z')
const ADMIN = '7'

const request: ConsentRequest = {
  clientId: 'mcp_abc',
  redirectUri: 'https://claude.ai/api/mcp/auth_callback',
  state: 'xyz',
  codeChallenge: 'a'.repeat(43),
  resource: 'https://sprechereast.com/api/mcp',
  scope: 'read',
}

/** Made by `signConsent` in `domain/oauth/consent.ts` before #1927, for admin 7 with `SECRET` at `NOW` */
const PINNED = '1795695000.OMz7tLgA43fsV7NwY_H6XCOy8ytTWdVv7kwvpA74MSA'

const tickets = signedConsentTickets(SECRET)
const ticket = tickets.issue(request, ADMIN, NOW)
const accepts = (t: string, over: { secret?: string; now?: Date; admin?: string } = {}) =>
  signedConsentTickets(over.secret ?? SECRET).accepts(t, request, over.admin ?? ADMIN, over.now ?? NOW)

describeConsentTicketsContract('signed with a secret', async () => signedConsentTickets(SECRET))

describe('the signed consent tickets', () => {
  it('issue and accept the very ticket made before the signing moved', () => {
    expect(ticket).toBe(PINNED)
    expect(accepts(PINNED)).toBe(true)
  })

  it('refuse a ticket made with another secret', () => {
    expect(accepts(ticket, { secret: 'other' })).toBe(false)
  })

  it('refuse a tampered signature of the right length', () => {
    const [expiry, signature = ''] = ticket.split('.')
    const flipped = `${signature.startsWith('A') ? 'B' : 'A'}${signature.slice(1)}`
    expect(accepts(`${expiry}.${flipped}`)).toBe(false)
  })

  it('refuse a stretched expiry, since the expiry is part of what is signed', () => {
    const [expiry, signature] = ticket.split('.')
    const stretched = `${Number(expiry) + 100_000}.${signature}`
    const afterTheReal = new Date(NOW.getTime() + (OAUTH_LIFETIMES.consentSeconds + 100) * 1000)
    expect(accepts(stretched, { now: afterTheReal })).toBe(false)
  })

  it('refuse a signature of the wrong length, or an old signature on a new expiry', () => {
    expect(accepts(`${ticket}x`)).toBe(false)
    expect(accepts('9999999999.AAAA')).toBe(false)
    expect(accepts(`9999999999.${ticket.split('.')[1]}`)).toBe(false)
  })

  it('issue no ticket for an id no account could have, and accept none for it', () => {
    for (const id of ['abc', '0', '', '007', '-7', '7.0']) {
      expect(() => tickets.issue(request, id, NOW)).toThrow()
      expect(accepts(ticket, { admin: id })).toBe(false)
    }
  })
})
