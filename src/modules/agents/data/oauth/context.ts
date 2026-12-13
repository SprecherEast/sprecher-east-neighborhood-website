import 'server-only'

import configPromise from '@payload-config'
import { getPayload, type Payload } from 'payload'

import { getServerSideURL } from '@/platform/lib/getURL'
import { toStoredId } from '@/platform/payload/storedId'

import { signConsent, verifyConsent } from '../../domain/oauth/consent'
import { mcpResource, siteOrigin } from '../../domain/oauth/resource'
import type { ConsentTickets } from '../../domain/ports'

/** The Payload the sign-in runs on. */
export const getOAuthPayload = (): Promise<Payload> => getPayload({ config: configPromise })

/**
 * What the OAuth requests not yet on the ports need (#1926): Payload, this site's address and the
 * MCP address (the audience).
 */
export async function getOAuthContext(): Promise<{
  payload: Payload
  origin: string
  resource: string
}> {
  const origin = siteOrigin(getServerSideURL())
  return { payload: await getOAuthPayload(), origin, resource: mcpResource(origin) }
}

/**
 * The consent tickets on Payload (the `ConsentTickets` port, #1925): signed with the site's
 * secret (`consent.ts`), which stays on this side, over the admin's stored id, so a ticket is the
 * same as before ids became text. An id no account could have gets no ticket and is accepted by
 * none.
 */
export const payloadConsentTickets = (payload: Payload): ConsentTickets => ({
  issue(request, adminId, now) {
    const stored = toStoredId(adminId)
    if (stored === null) throw new Error('A consent ticket was asked for an id no account has')
    return signConsent(request, { adminId: stored, now, secret: payload.secret })
  },
  accepts(ticket, request, adminId, now) {
    const stored = toStoredId(adminId)
    if (stored === null) return false
    return verifyConsent(ticket, request, { adminId: stored, now, secret: payload.secret })
  },
})
