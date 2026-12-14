import 'server-only'

import { createHmac, timingSafeEqual } from 'node:crypto'

import { toStoredId } from '@/platform/payload/storedId'

import {
  consentExpiry,
  consentText,
  consentTicket,
  readTicket,
  type ConsentRequest,
} from '../../domain/oauth/consent'
import type { ConsentTickets } from '../../domain/ports'

/** The signature over the consent text: HMAC-SHA256 with the site's secret, as base64url. */
const sign = (secret: string, request: ConsentRequest, adminId: number, expires: number) =>
  createHmac('sha256', secret)
    .update(consentText(request, adminId, expires))
    .digest('base64url')

/**
 * The consent tickets signed with the site's secret (the `ConsentTickets` port, #1925, #1927),
 * which stays on this side, so no use case holds it. A ticket signs the admin's stored id, so it is
 * the same as before ids became text; an id no account could have gets no ticket and is accepted
 * by none. The signature is compared in constant time, and only when the lengths match.
 */
export const signedConsentTickets = (secret: string): ConsentTickets => ({
  issue(request, adminId, now) {
    const stored = toStoredId(adminId)
    if (stored === null) throw new Error('A consent ticket was asked for an id no account has')
    const expires = consentExpiry(now)
    return consentTicket(expires, sign(secret, request, stored, expires))
  },
  accepts(ticket, request, adminId, now) {
    const stored = toStoredId(adminId)
    if (stored === null) return false
    const read = readTicket(ticket, now)
    if (read === null) return false
    const given = Buffer.from(read.signature)
    const wanted = Buffer.from(sign(secret, request, stored, read.expires))
    return given.length === wanted.length && timingSafeEqual(given, wanted)
  },
})
