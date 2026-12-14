import type { ItemId } from '@/platform/lib/itemId'

import type { ConfirmationStore } from '../domain/ports'
import type { Confirmation } from '../domain/types'

/*
 * The in-memory fake of the storage port (#1887, #1892): keeps each confirmation with the token of its
 * newest link, so the use cases' tests run without Payload. The contract suite holds it to the
 * same promises as the Payload store.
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

/** A confirmation and the token of its newest link. */
export type HeldConfirmation = { confirmation: Confirmation; token: string }

/** The fake, and `replaceLink`, which a newer link for a record does: the older token stops working. */
export type InMemoryConfirmationStore = ConfirmationStore & {
  replaceLink(id: ItemId, token: string): void
}

export function inMemoryConfirmationStore(
  held: HeldConfirmation[] = [],
): InMemoryConfirmationStore {
  const byId = new Map(held.map((entry) => [entry.confirmation.id, { ...entry }]))
  return {
    async findByLinkToken(token) {
      for (const entry of byId.values()) {
        if (entry.token === token) return { ...entry.confirmation }
      }
      return null
    },
    // Checked and written in one step, as the real store's conditional write is
    async confirmOnce(id, at) {
      const entry = byId.get(id)
      if (!entry || entry.confirmation.confirmedAt) return false
      entry.confirmation = { ...entry.confirmation, confirmedAt: at, welcomeSentAt: at }
      return true
    },
    replaceLink(id, token) {
      const entry = byId.get(id)
      if (entry) entry.token = token
    },
  }
}
