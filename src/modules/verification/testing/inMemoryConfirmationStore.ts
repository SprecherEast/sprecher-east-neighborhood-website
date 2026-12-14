import type { ItemId } from '@/platform/lib/itemId'

import type { ConfirmationStore, NewLink } from '../domain/ports'
import type { Confirmation } from '../domain/types'

/*
 * The in-memory fake of the storage port (#1887, #1892, #1894): keeps each confirmation with the
 * token of its newest link, so the use cases' tests run without Payload. The contract suite holds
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

/** A confirmation and the token of its newest link. */
export type HeldConfirmation = { confirmation: Confirmation; token: string }

/** The window and expiry a new link writes on its record. */
const withLink = (confirmation: Confirmation, link: NewLink): Confirmation => ({
  ...confirmation,
  sendCount: link.sendCount,
  sendWindowStart: link.sendWindowStart,
  tokenExpiresAt: link.expiresAt,
})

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
      byId.set(confirmation.id, { confirmation, token })
      return token
    },
    async replaceLink(id, link) {
      const entry = byId.get(id)
      if (!entry) throw new Error('No record has this id')
      entry.confirmation = withLink(entry.confirmation, link)
      entry.token = nextToken()
      return entry.token
    },
    // Checked and written in one step, as the real store's conditional write is
    async confirmOnce(id, at) {
      const entry = byId.get(id)
      if (!entry || entry.confirmation.confirmedAt) return false
      entry.confirmation = { ...entry.confirmation, confirmedAt: at, welcomeSentAt: at }
      return true
    },
  }
}
