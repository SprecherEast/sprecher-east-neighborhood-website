import 'server-only'

import type { Payload } from 'payload'

import type { EmailConfirmation } from '@/payload-types'
import { sha256Hex } from '@/platform/lib/sha256'
import { toItemId } from '@/platform/payload/storedId'

import { EMAIL_CONFIRMATIONS } from '../domain/paths'
import type { ConfirmationStore } from '../domain/ports'
import type { Confirmation } from '../domain/types'

/*
 * The storage port on Payload (#1887). The collection is admin-only and the link's token is the
 * proof, so reads bypass access; the database holds only the token's hash.
 */

/** Maps a stored document to the record the port hands over. */
function toConfirmation(doc: EmailConfirmation): Confirmation {
  return {
    id: toItemId(doc.id),
    email: doc.email,
    confirmedAt: doc.confirmedAt || null,
    tokenExpiresAt: doc.tokenExpiresAt || null,
    sendCount: doc.sendCount ?? 0,
    sendWindowStart: doc.sendWindowStart || null,
    welcomeSentAt: doc.welcomeSentAt || null,
  }
}

/** The confirmations store over the Payload `open` resolves to. */
export function payloadConfirmationStore(open: () => Promise<Payload>): ConfirmationStore {
  return {
    async findByLinkToken(token) {
      const payload = await open()
      const { docs } = await payload.find({
        collection: EMAIL_CONFIRMATIONS,
        where: { tokenHash: { equals: sha256Hex(token) } },
        limit: 1,
        depth: 0,
        pagination: false,
        // The per-address window is in hidden fields
        showHiddenFields: true,
        // The collection is admin-only; the link's token is the proof
        overrideAccess: true,
      })
      const doc = docs[0]
      return doc ? toConfirmation(doc) : null
    },
  }
}
