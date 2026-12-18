import { describe, expect, it, vi } from 'vitest'

import type { AccountStoreHarness } from '../accountStoreContract'
import {
  NEVER_GIVEN_PASSKEY as NEVER_GIVEN,
  newPasskey,
  OTHER_PUBLIC_KEY,
} from '../passkeyFixtures'
import { ACCOUNTS, ADA, GRACE, MINUTE, signInAs } from './fixtures'

/**
 * The contract's cases on an account's passkeys (#1890, #1891): a list holds only that account's,
 * oldest first, and the count follows it; a passkey the store never gave is none; a save only ever
 * adds, never over a stored credential ID, also for saves made at once; an account keeps one user
 * handle, also when asked for it at once; and a removal happens only while the passkey is that
 * account's, once.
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

    it('saves a new passkey on its account, added now and never used', async () => {
      const { passkeys, ada } = await adaAndGrace()
      const phone = newPasskey(ada, { label: 'Phone' })

      expect(await passkeys.save(phone)).toBe('saved')

      const [saved] = await passkeys.listFor(ada)
      expect(saved).toMatchObject({ ...phone, lastUsedAt: null, addedAt: expect.any(Date) })
      expect(await passkeys.find(saved?.id ?? NEVER_GIVEN)).toMatchObject({ label: 'Phone' })
    })

    it('saves a credential once: the same credential ID again, on any account, changes nothing', async () => {
      const { passkeys, ada, grace } = await adaAndGrace()
      const first = newPasskey(ada, { label: 'Phone' })
      expect(await passkeys.save(first)).toBe('saved')

      const again = { ...first, label: 'Again', publicKey: OTHER_PUBLIC_KEY }
      expect(await passkeys.save(again)).toBe('credential-taken')
      expect(await passkeys.save({ ...again, accountId: grace })).toBe('credential-taken')

      expect(await passkeys.listFor(ada)).toMatchObject([
        { label: 'Phone', publicKey: first.publicKey },
      ])
      expect(await passkeys.listFor(grace)).toEqual([])
    })

    it('saves one of several saves of the same credential made at once, on any account', async () => {
      const { passkeys, ada, grace } = await adaAndGrace()
      const first = newPasskey(ada, { label: 'Phone' })
      const copies = [first, { ...first, accountId: grace }, { ...first, label: 'Again' }]

      const outcomes = await Promise.all(copies.map((copy) => passkeys.save(copy)))

      expect(outcomes.filter((outcome) => outcome === 'saved')).toHaveLength(1)
      expect(outcomes.filter((outcome) => outcome === 'credential-taken')).toHaveLength(2)
      const held = [...(await passkeys.listFor(ada)), ...(await passkeys.listFor(grace))]
      expect(held.map(({ credentialId }) => credentialId)).toEqual([first.credentialId])
    })

    it('counts the account’s passkeys as they are saved and removed', async () => {
      const { passkeys, addPasskey, ada, grace } = await adaAndGrace()
      expect(await passkeys.countFor(ada)).toBe(0)

      const phone = await addPasskey(ada, 'Phone')
      await passkeys.save(newPasskey(ada, { label: 'Laptop' }))
      await addPasskey(grace, 'Security key')
      expect(await passkeys.countFor(ada)).toBe(2)

      await passkeys.removeOwn(ada, phone)
      expect(await passkeys.countFor(ada)).toBe(1)
      expect(await passkeys.countFor(grace)).toBe(1)
    })

    it('gives an account one user handle, the same on every ask, and another account its own', async () => {
      const { passkeys, ada, grace } = await adaAndGrace()

      const adas = await passkeys.userHandleFor(ada)
      expect(await passkeys.userHandleFor(ada)).toBe(adas)
      const graces = await passkeys.userHandleFor(grace)

      expect(graces).not.toBe(adas)
      expect([adas, graces]).not.toContain(ADA.email)
      expect([adas, graces]).not.toContain(String(ada))
    })

    it('gives one user handle when it is asked for at once, and the same on a later ask', async () => {
      const { passkeys, ada } = await adaAndGrace()

      const handles = await Promise.all(
        Array.from({ length: 5 }, () => passkeys.userHandleFor(ada)),
      )

      expect(new Set(handles).size).toBe(1)
      expect(await passkeys.userHandleFor(ada)).toBe(handles[0])
    })
  })
}
