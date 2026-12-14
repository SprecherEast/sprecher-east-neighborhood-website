import { describe, expect, it } from 'vitest'

import { OAUTH_LIFETIMES } from './constants'
import {
  consentExpiry,
  consentText,
  consentTicket,
  readTicket,
  type ConsentRequest,
} from './consent'

/*
 * What a consent ticket binds and when it expires (#1501, #1927). How it is signed is the adapter's
 * (`data/oauth/consentTickets.test.ts`), so these cases name no secret.
 */

const NOW = new Date('2026-11-26T12:00:00Z')
const NOW_SECONDS = 1795694400
const EXPIRES = NOW_SECONDS + OAUTH_LIFETIMES.consentSeconds

const request: ConsentRequest = {
  clientId: 'mcp_abc',
  redirectUri: 'https://claude.ai/api/mcp/auth_callback',
  state: 'xyz',
  codeChallenge: 'a'.repeat(43),
  resource: 'https://sprechereast.com/api/mcp',
  scope: 'read',
}

const text = consentText(request, 7, EXPIRES)
const later = (seconds: number) => new Date(NOW.getTime() + seconds * 1000)

describe('the consent text', () => {
  it('is exactly what was signed before this moved (consent-v1, field for field)', () => {
    expect(text).toBe(
      '["consent-v1",7,1795695000,"mcp_abc","https://claude.ai/api/mcp/auth_callback","xyz",' +
        `"${'a'.repeat(43)}","https://sprechereast.com/api/mcp","read"]`,
    )
  })

  it.each(Object.keys(request) as (keyof ConsentRequest)[])('changes when %s changes', (field) => {
    expect(consentText({ ...request, [field]: `${request[field]}x` }, 7, EXPIRES)).not.toBe(text)
  })

  it('changes with the admin and with the expiry', () => {
    expect(consentText(request, 8, EXPIRES)).not.toBe(text)
    expect(consentText(request, 7, EXPIRES + 1)).not.toBe(text)
  })

  it('does not confuse fields that share characters', () => {
    expect(consentText({ ...request, state: 'ab', scope: 'c' }, 7, EXPIRES)).not.toBe(
      consentText({ ...request, state: 'a', scope: 'bc' }, 7, EXPIRES),
    )
  })
})

describe('the consent expiry', () => {
  it('is the consent lifetime after now, in whole seconds', () => {
    expect(consentExpiry(NOW)).toBe(EXPIRES)
    expect(consentExpiry(new Date(NOW.getTime() + 999))).toBe(EXPIRES)
  })
})

describe('reading a ticket', () => {
  const ticket = consentTicket(EXPIRES, 'c2lnbmF0dXJl')

  it('writes the expiry and the signature, and reads them back while unexpired', () => {
    expect(ticket).toBe('1795695000.c2lnbmF0dXJl')
    expect(readTicket(ticket, NOW)).toEqual({ expires: EXPIRES, signature: 'c2lnbmF0dXJl' })
    expect(readTicket(ticket, later(OAUTH_LIFETIMES.consentSeconds - 1))).not.toBeNull()
  })

  it('reads nothing once it expires, also at the exact moment', () => {
    expect(readTicket(ticket, later(OAUTH_LIFETIMES.consentSeconds))).toBeNull()
    expect(readTicket(ticket, later(6000))).toBeNull()
  })

  it.each(['', 'abc', '.', '123.', '.abc', 'x.y', '1.2.3', 'NaN.abc', '-1.abc', '1e9.abc'])(
    'reads nothing from junk %j',
    (junk) => {
      expect(readTicket(junk, NOW)).toBeNull()
    },
  )

  it('reads nothing from a ticket with a part added, or an expiry of more than 12 digits', () => {
    expect(readTicket(`${ticket}.extra`, NOW)).toBeNull()
    expect(readTicket('1234567890123.abc', NOW)).toBeNull()
  })
})
