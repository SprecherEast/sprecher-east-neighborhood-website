import { describe, expect, it } from 'vitest'

import type { AccountStoreHarness } from '../accountStoreContract'
import {
  ACCOUNTS,
  ADA,
  GRACE,
  isSignedInHere,
  lockOut,
  NOBODY,
  signIn,
  UNCONFIRMED,
} from './fixtures'

/** The contract's cases on signing in with a password. */
export function describeSignIn(harness: () => AccountStoreHarness) {
  describe('signing in with a password', () => {
    it('signs this browser in with an account’s own address and password', async () => {
      const { store } = await harness().seed(ACCOUNTS)

      expect(await signIn(store, ADA.email, ADA.password)).toBe('signed-in')
      expect(await isSignedInHere(store)).toBe(true)
    })

    it('matches the address whatever its case', async () => {
      const { store } = await harness().seed(ACCOUNTS)

      expect(await signIn(store, 'Ada@Example.COM', ADA.password)).toBe('signed-in')
    })

    it('gives one refusal for an unknown address, a wrong password or an unconfirmed account', async () => {
      const { store } = await harness().seed(ACCOUNTS)

      expect(await signIn(store, NOBODY, ADA.password)).toBe('refused')
      expect(await signIn(store, ADA.email, GRACE.password)).toBe('refused')
      expect(await signIn(store, UNCONFIRMED.email, UNCONFIRMED.password)).toBe('refused')
      expect(await isSignedInHere(store)).toBe(false)
    })

    it('locks an account after many wrong passwords, then refuses the right one the same way', async () => {
      const { store } = await harness().seed(ACCOUNTS)

      await lockOut(store, ADA.email)

      expect(await signIn(store, ADA.email, ADA.password)).toBe('refused')
      expect(await isSignedInHere(store)).toBe(false)
      // Only that account: another still signs in
      expect(await signIn(store, GRACE.email, GRACE.password)).toBe('signed-in')
    })

    it('signs in for "Keep me signed in" too', async () => {
      const { store } = await harness().seed(ACCOUNTS)

      expect(await store.signIn({ ...ADA, rememberMe: true })).toBe('signed-in')
      expect(await isSignedInHere(store)).toBe(true)
    })

    it('signs in only the browser that asked', async () => {
      const { store, useBrowser } = await harness().seed(ACCOUNTS)
      expect(await signIn(store, ADA.email, ADA.password)).toBe('signed-in')

      useBrowser('another')

      expect(await isSignedInHere(store)).toBe(false)
    })
  })
}
