import type { AccountId, PasskeyId } from '../domain/ids'
import type { PasskeyStore } from '../domain/passkeyPorts'
import type { NewPasskey, StoredPasskey } from '../domain/passkeys'
import { testPasskeyId } from './ids'

/*
 * An in-memory store of passkeys for the use-case tests (#1890, #1891, #1893), held to the
 * Accounts storage port's contract (`contract/passkeys.ts`, `contract/passkeyUse.ts`) like the
 * Payload adapter: a list is one account's, oldest first, a save only ever adds and never over a
 * stored credential ID, each account keeps one user handle, a removal happens only while the
 * passkey is that account's, and a use raises the counter only when the new one is higher.
 * Two saves or two handle asks at the same moment hold here as on Payload: each call reads and
 * writes with no `await` in between, so JavaScript runs it whole before the next one starts.
 */

export type InMemoryPasskeyStore = PasskeyStore & {
  /** Holds a passkey as if it was saved now, for a test to start from; gives its id. */
  add(passkey: NewPasskey): PasskeyId
  /** Forgets every passkey of `account`, as deleting the account does (`inMemoryHousekeeping.ts`). */
  removeAllOf(account: AccountId): void
}

export function inMemoryPasskeyStore(): InMemoryPasskeyStore {
  const held = new Map<PasskeyId, StoredPasskey>()
  const handles = new Map<AccountId, string>()
  let made = 0
  const ofAccount = (account: AccountId) =>
    [...held.values()].filter(({ accountId }) => accountId === account)

  const add = (passkey: NewPasskey) => {
    const id = testPasskeyId(++made)
    held.set(id, { ...passkey, id, addedAt: new Date(), lastUsedAt: null })
    return id
  }

  return {
    add,

    removeAllOf(account) {
      for (const { id } of ofAccount(account)) held.delete(id)
    },

    async listFor(account) {
      return ofAccount(account)
        .sort((a, b) => a.addedAt.getTime() - b.addedAt.getTime())
        .map((passkey) => ({ ...passkey }))
    },

    countFor: async (account) => ofAccount(account).length,

    async find(passkey) {
      const found = held.get(passkey)
      return found ? { ...found } : null
    },

    async findByCredentialId(credentialId) {
      const found = [...held.values()].find((passkey) => passkey.credentialId === credentialId)
      return found ? { ...found } : null
    },

    findUserHandle: async (account) => handles.get(account) ?? null,

    async recordUse(passkey, counter, now) {
      const found = held.get(passkey)
      if (!found) return false
      found.lastUsedAt = new Date(now)
      if (counter <= found.counter) return false
      found.counter = counter
      return true
    },

    async userHandleFor(account) {
      const handle = handles.get(account) ?? `user-handle-${handles.size + 1}`
      handles.set(account, handle)
      return handle
    },

    async save(passkey) {
      const taken = [...held.values()].some(
        ({ credentialId }) => credentialId === passkey.credentialId,
      )
      if (taken) return 'credential-taken'
      add(passkey)
      return 'saved'
    },

    async removeOwn(account, passkey) {
      if (held.get(passkey)?.accountId !== account) return false
      return held.delete(passkey)
    },
  }
}
