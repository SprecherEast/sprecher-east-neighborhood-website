import { describe, expect, it } from 'vitest'

import type { AccountStoreHarness } from '../accountStoreContract'
import { GOOGLE, newGoogleSubject } from '../googleFixtures'
import { idsNamingNothing } from '../ids'
import { ACCOUNTS, ADA, signInAs } from './fixtures'

/**
 * The contract's case on ids the store never gives (#1908): an id is the kernel's opaque text,
 * which only the store makes, so text it never gave, also text written like one of its ids but not
 * as it writes them, names nothing. Each member that takes an account or a passkey answers it as
 * a missing one, never an error and never another account's or passkey's answer, and changes
 * nothing.
 */
export function describeUnknownIds(harness: () => AccountStoreHarness) {
  describe('ids the store never gave', () => {
    /** Ada signed in, with a passkey and a Google link. */
    async function adaWithAll() {
      const seeded = await harness().seed(ACCOUNTS)
      const ada = await signInAs(seeded, 'first', ADA)
      const passkey = await seeded.addPasskey(ada, 'Phone')
      await seeded.linkProvider(ada, GOOGLE, newGoogleSubject())
      return { ...seeded, ada, passkey }
    }

    it('answers an account id that names nothing as a missing account, and changes nothing', async () => {
      const { store, passkeys, providerLinks, housekeeping, ada } = await adaWithAll()

      for (const id of idsNamingNothing(ada)) {
        expect(await store.signInStanding(id)).toBeNull()
        expect(await store.emailOf(id)).toBeNull()
        expect(await passkeys.listFor(id)).toEqual([])
        expect(await passkeys.countFor(id)).toBe(0)
        expect(await passkeys.findUserHandle(id)).toBeNull()
        expect(await providerLinks.isLinked(id, GOOGLE)).toBe(false)
        expect(await providerLinks.link(id, GOOGLE, newGoogleSubject())).toBe(false)
        expect(await providerLinks.unlink(id, GOOGLE)).toBe(false)
        await housekeeping.forgetPasskeysOf(id)
      }

      expect(await passkeys.countFor(ada)).toBe(1)
      expect(await providerLinks.isLinked(ada, GOOGLE)).toBe(true)
    })

    it('answers a passkey id that names nothing as a missing passkey, and changes nothing', async () => {
      const { passkeys, ada, passkey } = await adaWithAll()
      const before = await passkeys.find(passkey)

      for (const id of idsNamingNothing(passkey)) {
        expect(await passkeys.find(id)).toBeNull()
        expect(await passkeys.recordUse(id, 99, new Date())).toBe(false)
        expect(await passkeys.removeOwn(ada, id)).toBe(false)
      }
      for (const id of idsNamingNothing(ada)) {
        expect(await passkeys.removeOwn(id, passkey)).toBe(false)
      }

      expect(await passkeys.find(passkey)).toEqual(before)
    })
  })
}
