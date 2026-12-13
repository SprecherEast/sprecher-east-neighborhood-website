import { isFromAnotherSite, type ItemId, type Viewer } from '@/platform/lib'

import { OAUTH_LIFETIMES } from '../domain/oauth/constants'
import type { ConsentRequest } from '../domain/oauth/consent'
import type { ConsentTickets, Viewers } from '../domain/ports'

/*
 * Fakes of the approval page's two ports, for the use-case and entry-file tests (#1925). The
 * tickets are held to the same contract as the adapter's (`consentTicketsContract.ts`), so a test on
 * them says what the signed tickets do.
 */

type Issued = { adminId: ItemId; request: ConsentRequest; expires: number }

const seconds = (at: Date) => Math.floor(at.getTime() / 1000)

const sameRequest = (a: ConsentRequest, b: ConsentRequest) =>
  JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort())

/** Tickets kept in memory: one names what it was issued for, and nothing else is a ticket. */
export function fakeConsentTickets(): ConsentTickets {
  const issued = new Map<string, Issued>()
  return {
    issue(request, adminId, now) {
      const ticket = `ticket-${issued.size + 1}`
      const expires = seconds(now) + OAUTH_LIFETIMES.consentSeconds
      issued.set(ticket, { adminId, request: { ...request }, expires })
      return ticket
    },
    accepts(ticket, request, adminId, now) {
      const found = issued.get(ticket)
      return (
        found !== undefined &&
        found.adminId === adminId &&
        sameRequest(found.request, request) &&
        found.expires > seconds(now)
      )
    },
  }
}

/** One account signed in on every request from this site, as `viewer`; nobody from another site. */
export const fakeViewers = (viewer: Viewer | null): Viewers => ({
  viewerOf: async (headers) => (isFromAnotherSite(headers) ? null : viewer),
})
