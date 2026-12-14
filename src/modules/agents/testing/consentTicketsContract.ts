import { beforeAll, describe, expect, it } from 'vitest'

import { OAUTH_LIFETIMES } from '../domain/oauth/constants'
import type { ConsentRequest } from '../domain/oauth/consent'
import type { ConsentTickets } from '../domain/ports'

/*
 * The consent tickets' contract (#1925): one suite, run against the adapter's signed tickets and
 * the fake, so the use-case tests on the fake say what the approval does. A ticket is accepted only
 * for the admin and the exact request it was issued for, and only until it expires; no case names
 * how a ticket is made. Runners: `testing/fakeConsent.test.ts` (the fake),
 * `data/oauth/consentTickets.test.ts` (signed with a secret) and `data/oauth/viewer.payload.test.ts`
 * (as the adapter binds it, with the site's secret). Admin ids are ids a store gives.
 */

const REQUEST: ConsentRequest = {
  clientId: 'mcp_contract',
  redirectUri: 'https://claude.ai/api/mcp/auth_callback',
  state: 'state-1',
  codeChallenge: 'c'.repeat(43),
  resource: 'https://sprechereast.com/api/mcp',
  scope: 'read suggest',
}
const ADMIN = '7'
const ISSUED_AT = new Date('2026-12-13T12:00:00.000Z')
const later = (seconds: number) => new Date(ISSUED_AT.getTime() + seconds * 1000)

/** Runs the contract against the tickets `setup` gives. */
export function describeConsentTicketsContract(name: string, setup: () => Promise<ConsentTickets>) {
  describe(`the consent tickets: ${name}`, () => {
    let tickets: ConsentTickets
    let ticket: string

    beforeAll(async () => {
      tickets = await setup()
      ticket = tickets.issue(REQUEST, ADMIN, ISSUED_AT)
    }, 60_000)

    it('accepts a ticket for the admin and the request it was issued for', () => {
      expect(tickets.accepts(ticket, { ...REQUEST }, ADMIN, ISSUED_AT)).toBe(true)
    })

    it('accepts it until it expires, and never after', () => {
      const lifetime = OAUTH_LIFETIMES.consentSeconds
      expect(tickets.accepts(ticket, REQUEST, ADMIN, later(lifetime - 1))).toBe(true)
      expect(tickets.accepts(ticket, REQUEST, ADMIN, later(lifetime))).toBe(false)
    })

    it("refuses another admin's ticket", () => {
      expect(tickets.accepts(ticket, REQUEST, '8', ISSUED_AT)).toBe(false)
    })

    it.each(Object.keys(REQUEST) as (keyof ConsentRequest)[])(
      'refuses it for a request with another %s',
      (field) => {
        const changed = { ...REQUEST, [field]: `${REQUEST[field]}x` }
        expect(tickets.accepts(ticket, changed, ADMIN, ISSUED_AT)).toBe(false)
      },
    )

    it('refuses what it never issued', () => {
      for (const forged of ['', 'abc', `${ticket}x`, `x${ticket}`, `${ticket}.x`]) {
        expect(tickets.accepts(forged, REQUEST, ADMIN, ISSUED_AT)).toBe(false)
      }
    })

    it('issues a ticket another request or admin cannot use', () => {
      const other = tickets.issue({ ...REQUEST, state: 'state-2' }, '8', ISSUED_AT)
      expect(tickets.accepts(other, REQUEST, ADMIN, ISSUED_AT)).toBe(false)
      expect(tickets.accepts(other, { ...REQUEST, state: 'state-2' }, '8', ISSUED_AT)).toBe(true)
    })
  })
}
