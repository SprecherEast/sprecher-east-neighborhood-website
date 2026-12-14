import type { ItemId } from '@/platform/lib/itemId'

import type { ConfirmationStore, NewLink } from '../domain/ports'
import type { Confirmation } from '../domain/types'

/*
 * The in-memory fake of the storage port (#1887, #1892, #1894, #1897): keeps each confirmation with
 * the token of its newest link and when that link was sent, so the use cases' tests run without
 * Payload. The contract suite holds
 * it to the same promises as the Payload store.
 */

/** A confirmation as a test needs it: an unconfirmed address with no sends, changed by `overrides`. */
export function fakeConfirmation(overrides: Partial<Confirmation> & { id: ItemId }): Confirmation {
  return {
    email: 'ana@example.com',
    confirmedAt: null,
    tokenExpiresAt: null,
    sendCount: 0,
    sendWindowStart: null,
    welcomeSentAt: null,
    ...overrides,
  }
}

/** A confirmation, the token of its newest link and when that link was sent (an ISO date). */
export type HeldConfirmation = {
  confirmation: Confirmation
  token: string
  lastSentAt?: string | null
}

/** The window and expiry a new link writes on its record. */
const withLink = (confirmation: Confirmation, link: NewLink): Confirmation => ({
  ...confirmation,
  sendCount: link.sendCount,
  sendWindowStart: link.sendWindowStart,
  tokenExpiresAt: link.expiresAt,
})

/** Whether the ISO date `at` is before the ISO date `cutoff`; never for no date. */
const isBefore = (at: string | null | undefined, cutoff: string) =>
  Boolean(at) && Date.parse(at ?? '') < Date.parse(cutoff)

export function inMemoryConfirmationStore(held: HeldConfirmation[] = []): ConfirmationStore {
  const byId = new Map(held.map((entry) => [entry.confirmation.id, { ...entry }]))
  let issued = 0
  /** A token in the site's shape, different for every link this fake hands out. */
  const nextToken = () => `fake${++issued}`.padEnd(43, '-')

  /** A copy of the first record `matches` holds, or `null`. */
  const findOne = async (matches: (entry: HeldConfirmation) => boolean) => {
    const entry = [...byId.values()].find(matches)
    return entry ? { ...entry.confirmation } : null
  }

  return {
    findByAddress: (address) => findOne((entry) => entry.confirmation.email === address),
    findByLinkToken: (token) => findOne((entry) => entry.token === token),
    // Checked and written in one step, as the real store's unique address is
    async startWithLink(address, link) {
      if ([...byId.values()].some((entry) => entry.confirmation.email === address)) {
        throw new Error('This address has a record already')
      }
      let next = byId.size + 1
      while (byId.has(String(next))) next++
      const token = nextToken()
      const confirmation = withLink(fakeConfirmation({ id: String(next), email: address }), link)
      byId.set(confirmation.id, { confirmation, token, lastSentAt: link.sentAt })
      return token
    },
    async replaceLink(id, link) {
      const entry = byId.get(id)
      if (!entry) throw new Error('No record has this id')
      entry.confirmation = withLink(entry.confirmation, link)
      entry.token = nextToken()
      entry.lastSentAt = link.sentAt
      return entry.token
    },
    // Checked and written in one step, as the real store's conditional write is
    async confirmOnce(id, at) {
      const entry = byId.get(id)
      if (!entry || entry.confirmation.confirmedAt) return false
      entry.confirmation = { ...entry.confirmation, confirmedAt: at, welcomeSentAt: at }
      return true
    },
    // Each delete checks and removes in one step, as the real store's one statement does
    async deleteUnconfirmedLastSentBefore(cutoff) {
      const expired = [...byId.values()].filter(
        ({ confirmation, lastSentAt }) => !confirmation.confirmedAt && isBefore(lastSentAt, cutoff),
      )
      for (const { confirmation } of expired) byId.delete(confirmation.id)
      return expired.length
    },
    async listConfirmedBefore(cutoff) {
      return [...byId.values()]
        .filter(({ confirmation }) => isBefore(confirmation.confirmedAt, cutoff))
        .map(({ confirmation }) => ({ id: confirmation.id, address: confirmation.email }))
    },
    async deleteStillConfirmedBefore(ids, cutoff) {
      let deleted = 0
      for (const id of ids) {
        const entry = byId.get(id)
        if (entry && isBefore(entry.confirmation.confirmedAt, cutoff)) {
          byId.delete(id)
          deleted++
        }
      }
      return deleted
    },
  }
}
