import { describe, expect, it } from 'vitest'

import type { AccountStoreHarness } from '../accountStoreContract'
import {
  ACCOUNTS,
  ADA,
  GRACE,
  lockOut,
  MANY_TRIES,
  NOBODY,
  signIn,
  UNCONFIRMED,
  WRONG_PASSWORD,
} from './fixtures'

/**
 * The contract's cases on what the password step reads about the account that uses the address
 * Google verified (#1896): the account and its standing, found by its address, and whether a
 * password is its own, checked as a sign-in checks it, so a wrong one counts towards the lockout
 * and every refusal is the same `false`.
 */
export function describePasswordCheck(harness: () => AccountStoreHarness) {
  describe('finding an account by its address and checking its password', () => {
    it('finds the account that uses an address, with its standing, and none for an unused one', async () => {
      const { store, idOf } = await harness().seed(ACCOUNTS)

      expect(await store.findByEmail(ADA.email)).toEqual({
        account: idOf(ADA.email),
        standing: { role: 'guest', verified: true, lockedUntil: null },
      })
      expect(await store.findByEmail(UNCONFIRMED.email)).toMatchObject({
        account: idOf(UNCONFIRMED.email),
        standing: { verified: false },
      })
      expect(await store.findByEmail(NOBODY)).toBeNull()
    })

    it('finds a locked account as locked until a moment to come', async () => {
      const { store } = await harness().seed(ACCOUNTS)

      await lockOut(store, ADA.email)

      const found = await store.findByEmail(ADA.email)
      expect(found?.standing.lockedUntil?.getTime()).toBeGreaterThan(Date.now())
    })

    it('answers yes to an account’s own password, and signs no browser in', async () => {
      const { store, sessions } = await harness().seed(ACCOUNTS)

      expect(await store.isPasswordFor(ADA.email, ADA.password)).toBe(true)

      expect(await sessions.current()).toBeNull()
    })

    it('answers the same no for a wrong password, an unused address and an unconfirmed account', async () => {
      const { store } = await harness().seed(ACCOUNTS)

      expect(await store.isPasswordFor(ADA.email, WRONG_PASSWORD)).toBe(false)
      expect(await store.isPasswordFor(ADA.email, GRACE.password)).toBe(false)
      expect(await store.isPasswordFor(NOBODY, ADA.password)).toBe(false)
      expect(await store.isPasswordFor(UNCONFIRMED.email, UNCONFIRMED.password)).toBe(false)
    })

    it('counts wrong passwords towards the lockout, as a sign-in does, and refuses the right one then', async () => {
      const { store } = await harness().seed(ACCOUNTS)

      for (let i = 0; i < MANY_TRIES; i++) await store.isPasswordFor(ADA.email, WRONG_PASSWORD)

      expect(await store.isPasswordFor(ADA.email, ADA.password)).toBe(false)
      expect(await signIn(store, ADA.email, ADA.password)).toBe('refused')
      expect(await store.isPasswordFor(GRACE.email, GRACE.password)).toBe(true)
    })

    it('refuses the right password for an account a sign-in locked', async () => {
      const { store } = await harness().seed(ACCOUNTS)

      await lockOut(store, ADA.email)

      expect(await store.isPasswordFor(ADA.email, ADA.password)).toBe(false)
    })
  })
}
