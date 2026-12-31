import { describe, expect, it } from 'vitest'

import type { AccountStoreHarness } from '../accountStoreContract'
import { NEVER_GIVEN_ACCOUNT, NEVER_GIVEN_PASSKEY, newCredentialId } from '../passkeyFixtures'
import { ACCOUNTS, ADA, GRACE, MINUTE } from './fixtures'

/**
 * The contract's cases on what signing in with a passkey asks of the passkey store (#1893): the
 * passkey an answer names is found by its credential ID, on whichever account; an account's user
 * handle is read as stored, and reading never makes one; and a use is recorded with its time,
 * raising the counter only when the new one is higher, and saying whether it did.
 */
export function describePasskeyUse(harness: () => AccountStoreHarness) {
  describe('using a passkey', () => {
    /**
     * Ada and Grace, signed in nowhere and with no passkey, their ids, and `later(n)`: the moment
     * `n` minutes after the seed.
     */
    async function adaAndGrace() {
      const seeded = await harness().seed(ACCOUNTS)
      const seededAt = Date.now()
      const later = (minutes: number) => new Date(seededAt + minutes * MINUTE)
      return { ...seeded, ada: seeded.idOf(ADA.email), grace: seeded.idOf(GRACE.email), later }
    }

    it('finds a passkey by its credential ID on whichever account, and none for one it doesn’t hold', async () => {
      const { passkeys, addPasskey, grace } = await adaAndGrace()
      const stored = await passkeys.find(await addPasskey(grace, 'Security key'))
      if (!stored) throw new Error('The seeded passkey is missing')

      expect(await passkeys.findByCredentialId(stored.credentialId)).toEqual(stored)
      expect(await passkeys.findByCredentialId(newCredentialId())).toBeNull()
    })

    it('reads an account’s user handle once it has one, and never makes one', async () => {
      const { passkeys, ada, grace } = await adaAndGrace()
      expect(await passkeys.findUserHandle(ada)).toBeNull()
      expect(await passkeys.findUserHandle(ada)).toBeNull()

      const adas = await passkeys.userHandleFor(ada)

      expect(await passkeys.findUserHandle(ada)).toBe(adas)
      expect(await passkeys.findUserHandle(grace)).toBeNull()
      expect(await passkeys.findUserHandle(NEVER_GIVEN_ACCOUNT)).toBeNull()
    })

    it('raises the counter only when the new one is higher, says so, and records each use’s time', async () => {
      const { passkeys, addPasskey, later, ada } = await adaAndGrace()
      const phone = await addPasskey(ada, 'Phone')

      expect(await passkeys.recordUse(phone, 5, later(1))).toBe(true)
      expect(await passkeys.find(phone)).toMatchObject({ counter: 5, lastUsedAt: later(1) })

      expect(await passkeys.recordUse(phone, 5, later(2))).toBe(false)
      expect(await passkeys.recordUse(phone, 3, later(3))).toBe(false)
      expect(await passkeys.find(phone)).toMatchObject({ counter: 5, lastUsedAt: later(3) })
    })

    it('keeps a counter that is zero at zero, and still records the use', async () => {
      const { passkeys, addPasskey, later, ada } = await adaAndGrace()
      const synced = await addPasskey(ada, 'Synced')

      expect(await passkeys.recordUse(synced, 0, later(1))).toBe(false)

      expect(await passkeys.find(synced)).toMatchObject({ counter: 0, lastUsedAt: later(1) })
    })

    it('records a use on that passkey alone', async () => {
      const { passkeys, addPasskey, later, ada, grace } = await adaAndGrace()
      const phone = await addPasskey(ada, 'Phone')
      const laptop = await addPasskey(ada, 'Laptop')
      const graces = await addPasskey(grace, 'Security key')

      expect(await passkeys.recordUse(phone, 7, later(1))).toBe(true)

      for (const untouched of [laptop, graces]) {
        expect(await passkeys.find(untouched)).toMatchObject({ counter: 0, lastUsedAt: null })
      }
    })

    it('answers false for a passkey it never gave, and changes nothing', async () => {
      const { passkeys, addPasskey, later, ada } = await adaAndGrace()
      const phone = await addPasskey(ada, 'Phone')

      expect(await passkeys.recordUse(NEVER_GIVEN_PASSKEY, 5, later(1))).toBe(false)

      expect(await passkeys.find(phone)).toMatchObject({ counter: 0, lastUsedAt: null })
      expect(await passkeys.listFor(ada)).toHaveLength(1)
    })
  })
}
