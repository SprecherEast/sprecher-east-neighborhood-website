import type { CollectionSlug, Payload, PayloadRequest, Where } from 'payload'

import type { EmailConfirmation } from '@/payload-types'
import { toItemId, toStoredId } from '@/platform/payload/storedId'

import type { ConfirmationStore, NewLink } from '../domain/ports'
import type { Confirmation } from '../domain/types'
import { hashLinkToken, newLinkToken } from './linkToken'

/*
 * The storage port on Payload (#1887, #1892, #1894, #1897). The collection is admin-only, and the
 * server decides for a visitor who may not read it (the link's token is the proof), and the
 * retention task runs as nobody, so reads and writes bypass access; the database holds only the
 * token's hash. No `server-only` guard: `cms.ts` loads this file through `adapter.ts`, and the
 * Payload command line loads `cms.ts` outside Next.js.
 */

/**
 * The collection this store reads and writes (`cms/emailConfirmations.ts`). Payload's generated
 * types accept only a slug the config has, so the two cannot drift apart (#1900).
 */
const COLLECTION = 'email-confirmations' satisfies CollectionSlug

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
      collection: COLLECTION,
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

  /** Every record matching `where`: its stored id and address. */
  async function findAll(where: Where) {
    const payload = await open()
    const { docs } = await payload.find({
      collection: COLLECTION,
      where,
      pagination: false,
      depth: 0,
      select: { email: true },
      overrideAccess: true,
      req,
    })
    return docs
  }

  /** How many records match `where`. */
  async function countOf(where: Where): Promise<number> {
    const payload = await open()
    const { totalDocs } = await payload.count({
      collection: COLLECTION,
      where,
      overrideAccess: true,
      req,
    })
    return totalDocs
  }

  /*
   * Deletes the records among `ids` that still match `where`, in one DELETE statement, so the
   * conditions are checked again as the rows go (Payload's `delete` finds first, then deletes each
   * id). Says how many went: those of `ids` there before, less those left after. The collection has
   * no delete hooks or versions to skip.
   */
  async function deleteStillMatching(ids: readonly number[], where: Where): Promise<number> {
    if (ids.length === 0) return 0
    const batch: Where = { id: { in: [...ids] } }
    const before = await countOf(batch)
    const payload = await open()
    await payload.db.deleteMany({
      collection: COLLECTION,
      where: { and: [batch, where] },
      req,
    })
    return before - (await countOf(batch))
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
        collection: COLLECTION,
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
        collection: COLLECTION,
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
     * doesn't set `updatedAt`, so it is set here. (It was `markConfirmed` in the former
     * `cms/store.ts`, the pattern decision 0021 and Accounts' passkey challenges point to.)
     */
    async confirmOnce(id, at) {
      const stored = toStoredId(id)
      if (stored === null) return false
      const payload = await open()
      const doc: unknown = await payload.db.updateOne({
        collection: COLLECTION,
        where: { and: [{ id: { equals: stored } }, { confirmedAt: { exists: false } }] },
        data: { confirmedAt: at, welcomeSentAt: at, updatedAt: at },
        req,
      })
      return doc !== null && doc !== undefined
    },

    // Read, then deleted only while still unconfirmed with its last link before the cutoff
    async deleteUnconfirmedLastSentBefore(cutoff) {
      const expired: Where = {
        and: [{ confirmedAt: { exists: false } }, { lastSentAt: { less_than: cutoff } }],
      }
      const docs = await findAll(expired)
      return deleteStillMatching(
        docs.map(({ id }) => id),
        expired,
      )
    },

    async listConfirmedBefore(cutoff) {
      const docs = await findAll({ confirmedAt: { less_than: cutoff } })
      return docs.map(({ id, email }) => ({ id: toItemId(id), address: email }))
    },

    // An id that is no stored id names nothing
    deleteStillConfirmedBefore: (ids, cutoff) =>
      deleteStillMatching(
        ids.map(toStoredId).filter((id): id is number => id !== null),
        { confirmedAt: { less_than: cutoff } },
      ),
  }
}
