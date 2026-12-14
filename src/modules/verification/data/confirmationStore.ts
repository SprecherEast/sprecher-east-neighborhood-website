import type { Payload, PayloadRequest, Where } from 'payload'

import type { EmailConfirmation } from '@/payload-types'
import { toItemId, toStoredId } from '@/platform/payload/storedId'

import { EMAIL_CONFIRMATIONS } from '../domain/paths'
import type { ConfirmationStore, NewLink } from '../domain/ports'
import type { Confirmation } from '../domain/types'
import { hashLinkToken, newLinkToken } from './linkToken'

/*
 * The storage port on Payload (#1887, #1892, #1894). The collection is admin-only, and the server
 * decides for a visitor who may not read it (the link's token is the proof), so reads and writes
 * bypass access; the database holds only the token's hash. No `server-only` guard: `cms.ts` loads
 * this file through `adapter.ts`, and the Payload command line loads `cms.ts` outside Next.js.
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

/** The fields a new link writes: the token's hash, never the token, and the window after the send. */
function toStoredLink(link: NewLink, tokenHash: string) {
  return {
    tokenHash,
    tokenExpiresAt: link.expiresAt,
    lastSentAt: link.sentAt,
    sendCount: link.sendCount,
    sendWindowStart: link.sendWindowStart,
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
  /** The one record matching `where`, with the hidden per-address window, or `null`. */
  async function findOne(where: Where): Promise<Confirmation | null> {
    const payload = await open()
    const { docs } = await payload.find({
      collection: EMAIL_CONFIRMATIONS,
      where,
      limit: 1,
      depth: 0,
      pagination: false,
      // The per-address window is in hidden fields
      showHiddenFields: true,
      overrideAccess: true,
      req,
    })
    const doc = docs[0]
    return doc ? toConfirmation(doc) : null
  }

  return {
    findByAddress: (address) => findOne({ email: { equals: address } }),

    findByLinkToken: (token) => findOne({ tokenHash: { equals: hashLinkToken(token) } }),

    // The address is unique in the collection, so a second record for it is refused; so is an
    // address Payload's stricter email check refuses (`cms/emailConfirmations.ts`)
    async startWithLink(address, link) {
      const { token, tokenHash } = newLinkToken()
      const payload = await open()
      await payload.create({
        collection: EMAIL_CONFIRMATIONS,
        data: { email: address, ...toStoredLink(link, tokenHash) },
        depth: 0,
        overrideAccess: true,
        req,
      })
      return token
    },

    // The new hash replaces the old one, so the older link finds nothing
    async replaceLink(id, link) {
      const stored = toStoredId(id)
      if (stored === null) throw new Error('No email confirmation has this id')
      const { token, tokenHash } = newLinkToken()
      const payload = await open()
      await payload.update({
        collection: EMAIL_CONFIRMATIONS,
        id: stored,
        data: toStoredLink(link, tokenHash),
        depth: 0,
        overrideAccess: true,
        req,
      })
      return token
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
