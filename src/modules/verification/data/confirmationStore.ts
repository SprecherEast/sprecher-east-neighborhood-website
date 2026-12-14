import type { Payload, PayloadRequest } from 'payload'

import type { EmailConfirmation } from '@/payload-types'
import { sha256Hex } from '@/platform/payload/sha256'
import { toItemId, toStoredId } from '@/platform/payload/storedId'

import { EMAIL_CONFIRMATIONS } from '../domain/paths'
import type { ConfirmationStore } from '../domain/ports'
import type { Confirmation } from '../domain/types'

/*
 * The storage port on Payload (#1887, #1892). The collection is admin-only and the link's token is
 * the proof, so reads and writes bypass access; the database holds only the token's hash. No
 * `server-only` guard: `cms.ts` loads this file through `adapter.ts`, and the Payload command line
 * loads `cms.ts` outside Next.js.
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

/**
 * The confirmations store over the Payload `open` resolves to. With `req`, a hook's request, every
 * read and write runs inside it (its transaction), as Payload expects inside a request.
 */
export function payloadConfirmationStore(
  open: () => Promise<Payload>,
  req?: PayloadRequest,
): ConfirmationStore {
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
        req,
      })
      const doc = docs[0]
      return doc ? toConfirmation(doc) : null
    },

    /*
     * This one write goes to the database adapter, not the Local API: Payload's `update` with a
     * `where` reads the matching rows first and then updates each by id, so two clicks at once both
     * win. The adapter's `updateOne` with a `where` puts the condition into the UPDATE itself, so
     * only one request changes the row; the other gets `null`. Nothing is skipped by going around
     * the Local API: this collection has no hooks, and access is bypassed here anyway. The adapter
     * doesn't set `updatedAt`, so it is set here. (It was `markConfirmed` in `cms/store.ts`, the
     * pattern decision 0021 and Accounts' passkey challenges point to.)
     */
    async confirmOnce(id, at) {
      const stored = toStoredId(id)
      if (stored === null) return false
      const payload = await open()
      const doc: unknown = await payload.db.updateOne({
        collection: EMAIL_CONFIRMATIONS,
        where: { and: [{ id: { equals: stored } }, { confirmedAt: { exists: false } }] },
        data: { confirmedAt: at, welcomeSentAt: at, updatedAt: at },
        req,
      })
      return doc !== null && doc !== undefined
    },
  }
}
