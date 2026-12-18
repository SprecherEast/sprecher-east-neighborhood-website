import { describe, expect, it, vi } from 'vitest'

import type { AccountStoreHarness } from '../accountStoreContract'
import { testPasskeyId } from '../ids'
import { ACCOUNTS, ADA, GRACE, MINUTE, signInAs } from './fixtures'

/** An id shaped like a store's own that no case was given. */
const NEVER_GIVEN = testPasskeyId(987_654)

/**
 * The contract's cases on an account's passkeys (#1890): a list holds only that account's, oldest
 * first; a passkey the store never gave is none; and a removal happens only while the passkey is
 * that account's, once.
 */
export function describePasskeys(harness: () => AccountStoreHarness) {
  describe('an account’s passkeys', () => {
    /** Ada signed in in the first browser and Grace in another, each with no passkey. */
    async function adaAndGrace() {
      const seeded = await harness().seed(ACCOUNTS)
      const grace = await signInAs(seeded, 'another', GRACE)
      const ada = await signInAs(seeded, 'first', ADA)
      return { ...seeded, ada, grace }
    }

    it('lists only that account’s passkeys, oldest first, and none before it has one', async () => {
      const { passkeys, addPasskey, ada, grace } = await adaAndGrace()
      expect(await passkeys.listFor(ada)).toEqual([])

      vi.useFakeTimers({ toFake: ['Date'], now: Date.now() })
      await addPasskey(ada, 'Laptop')
      vi.setSystemTime(Date.now() + MINUTE)
      await addPasskey(grace, 'Security key')
      vi.setSystemTime(Date.now() + MINUTE)
      await addPasskey(ada, 'Phone')

      const adas = await passkeys.listFor(ada)
      expect(adas.map(({ label }) => label)).toEqual(['Laptop', 'Phone'])
      expect(adas.map(({ accountId }) => accountId)).toEqual([ada, ada])
      expect(adas[0]).toMatchObject({ addedAt: expect.any(Date), lastUsedAt: null })
      expect((await passkeys.listFor(grace)).map(({ label }) => label)).toEqual(['Security key'])
    })

    it('finds a passkey by its id on whichever account, and none for an id it never gave', async () => {
      const { passkeys, addPasskey, grace } = await adaAndGrace()
      const id = await addPasskey(grace, 'Security key')

      expect(await passkeys.find(id)).toMatchObject({ id, accountId: grace, label: 'Security key' })
      expect(await passkeys.find(NEVER_GIVEN)).toBeNull()
    })

    it('never removes another account’s passkey: answers false and leaves it', async () => {
      const { passkeys, addPasskey, ada, grace } = await adaAndGrace()
      const graces = await addPasskey(grace, 'Security key')

      expect(await passkeys.removeOwn(ada, graces)).toBe(false)

      expect(await passkeys.find(graces)).toMatchObject({ accountId: grace })
      expect(await passkeys.listFor(grace)).toHaveLength(1)
    })

    it('removes the account’s own passkey once, and leaves its others', async () => {
      const { passkeys, addPasskey, ada } = await adaAndGrace()
      const phone = await addPasskey(ada, 'Phone')
      await addPasskey(ada, 'Laptop')

      expect(await passkeys.removeOwn(ada, phone)).toBe(true)
      expect(await passkeys.removeOwn(ada, phone)).toBe(false)

      expect(await passkeys.find(phone)).toBeNull()
      expect((await passkeys.listFor(ada)).map(({ label }) => label)).toEqual(['Laptop'])
    })

    it('answers false for an id it never gave, and changes nothing', async () => {
      const { passkeys, addPasskey, ada } = await adaAndGrace()
      await addPasskey(ada, 'Phone')

      expect(await passkeys.removeOwn(ada, NEVER_GIVEN)).toBe(false)

      expect(await passkeys.listFor(ada)).toHaveLength(1)
    })
  })
}
