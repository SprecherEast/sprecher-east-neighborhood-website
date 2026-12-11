import { describe, expect, it } from 'vitest'

import type { AccountStoreHarness } from '../accountStoreContract'
import { ACCOUNTS, ADA, GRACE, isSignedInHere, NEW_PASSWORD, signIn } from './fixtures'

/** The contract's cases on changing your own password: whose, with what, and which sessions stay. */
export function describePasswordChange(harness: () => AccountStoreHarness) {
  describe('changing your own password', () => {
    const change = { currentPassword: ADA.password, newPassword: NEW_PASSWORD }

    it('asks a browser where nobody is signed in to sign in, and changes nothing', async () => {
      const { store } = await harness().seed(ACCOUNTS)

      expect(await store.changeOwnPassword(change)).toBe('signed-out')

      expect(await signIn(store, ADA.email, ADA.password)).toBe('signed-in')
    })

    it('needs the account’s current password', async () => {
      const { store, useBrowser } = await harness().seed(ACCOUNTS)
      expect(await signIn(store, ADA.email, ADA.password)).toBe('signed-in')

      const wrong = { currentPassword: GRACE.password, newPassword: NEW_PASSWORD }
      expect(await store.changeOwnPassword(wrong)).toBe('wrong-password')

      useBrowser('another')
      expect(await signIn(store, ADA.email, ADA.password)).toBe('signed-in')
    })

    it('changes the password of the account signed in here, and no other', async () => {
      const { store, useBrowser } = await harness().seed(ACCOUNTS)
      expect(await signIn(store, ADA.email, ADA.password)).toBe('signed-in')

      expect(await store.changeOwnPassword(change)).toBe('changed')

      useBrowser('another')
      expect(await signIn(store, ADA.email, ADA.password)).toBe('refused')
      expect(await signIn(store, ADA.email, NEW_PASSWORD)).toBe('signed-in')
      expect(await signIn(store, GRACE.email, GRACE.password)).toBe('signed-in')
    })

    it('keeps this browser signed in and ends the account’s other sessions', async () => {
      const { store, useBrowser } = await harness().seed(ACCOUNTS)
      expect(await signIn(store, ADA.email, ADA.password)).toBe('signed-in')
      useBrowser('another')
      expect(await signIn(store, ADA.email, ADA.password)).toBe('signed-in')

      useBrowser('first')
      expect(await store.changeOwnPassword(change)).toBe('changed')

      expect(await isSignedInHere(store)).toBe(true)
      useBrowser('another')
      expect(await isSignedInHere(store)).toBe(false)
    })
  })
}
