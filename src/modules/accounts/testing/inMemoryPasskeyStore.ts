import type { PasskeyId } from '../domain/ids'
import type { NewPasskey, StoredPasskey } from '../domain/passkeys'
import type { PasskeyStore } from '../domain/ports'
import { testPasskeyId } from './ids'

/*
 * An in-memory store of passkeys for the use-case tests (#1890), held to the Accounts storage
 * port's contract (`contract/passkeys.ts`) like the Payload adapter: a list is one account's,
 * oldest first, and a removal happens only while the passkey is that account's.
 */

export type InMemoryPasskeyStore = PasskeyStore & {
  /** Holds a passkey as if it was added now; gives its id. Adding one is a later step's port. */
  add(passkey: NewPasskey): PasskeyId
}

export function inMemoryPasskeyStore(): InMemoryPasskeyStore {
  const held = new Map<PasskeyId, StoredPasskey>()
  let made = 0

  return {
    add(passkey) {
      const id = testPasskeyId(++made)
      held.set(id, { ...passkey, id, addedAt: new Date(), lastUsedAt: null })
      return id
    },

    async listFor(account) {
      return [...held.values()]
        .filter(({ accountId }) => accountId === account)
        .sort((a, b) => a.addedAt.getTime() - b.addedAt.getTime())
        .map((passkey) => ({ ...passkey }))
    },

    async find(passkey) {
      const found = held.get(passkey)
      return found ? { ...found } : null
    },

    async removeOwn(account, passkey) {
      if (held.get(passkey)?.accountId !== account) return false
      return held.delete(passkey)
    },
  }
}
