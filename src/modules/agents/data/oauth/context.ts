import 'server-only'

import configPromise from '@payload-config'
import { getPayload, type Payload } from 'payload'

import { toStoredId } from '@/platform/payload/storedId'

import { signConsent, verifyConsent } from '../../domain/oauth/consent'
import type { ConsentTickets } from '../../domain/ports'

/** The Payload the sign-in runs on. */
export const getOAuthPayload = (): Promise<Payload> => getPayload({ config: configPromise })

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
