import { describe, expect, it, vi } from 'vitest'

import { RESET_LINK_LIFETIME_MS } from '../../domain/linkLifetimes'
import type { AccountStoreHarness } from '../accountStoreContract'
import {
  ACCOUNTS,
  ADA,
  isSignedInHere,
  lockOut,
  mailedLink,
  NEW_PASSWORD,
  NOBODY,
  signIn,
  UNCONFIRMED,
} from './fixtures'

const MINUTE = 60_000

/** The contract's cases on reset links: who gets one, and what setting a password from it does. */
export function describeResetLinks(harness: () => AccountStoreHarness) {
  describe('reset links', () => {
    it('mails a link to a confirmed account only, and answers the same for every address', async () => {
      const { store, lastResetLink } = await harness().seed(ACCOUNTS)

      for (const email of [ADA.email, NOBODY, UNCONFIRMED.email]) {
        expect(await store.sendResetLink(email)).toBeUndefined()
      }

      expect(lastResetLink(ADA.email)).not.toBeNull()
      expect(lastResetLink(NOBODY)).toBeNull()
      expect(lastResetLink(UNCONFIRMED.email)).toBeNull()
    })

    it('sets the new password from the link once', async () => {
      const { store, lastResetLink } = await harness().seed(ACCOUNTS)
      await store.sendResetLink(ADA.email)
      const token = mailedLink(lastResetLink, ADA.email)

      expect(await store.setPasswordFromLink({ token, newPassword: NEW_PASSWORD })).toBe('set')

      expect(await signIn(store, ADA.email, ADA.password)).toBe('refused')
      expect(await signIn(store, ADA.email, NEW_PASSWORD)).toBe('signed-in')
      expect(await store.setPasswordFromLink({ token, newPassword: ADA.password })).toBe(
        'invalid-link',
      )
    })

    it('refuses a link it never mailed', async () => {
      const { store } = await harness().seed(ACCOUNTS)
      await store.sendResetLink(ADA.email)

      const token = '0123456789abcdef0123456789abcdef01234567'
      expect(await store.setPasswordFromLink({ token, newPassword: NEW_PASSWORD })).toBe(
        'invalid-link',
      )
      expect(await signIn(store, ADA.email, ADA.password)).toBe('signed-in')
    })

    it('refuses a link past its lifetime', async () => {
      const { store, lastResetLink } = await harness().seed(ACCOUNTS)
      await store.sendResetLink(ADA.email)
      const token = mailedLink(lastResetLink, ADA.email)

      vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + RESET_LINK_LIFETIME_MS + MINUTE })

      expect(await store.setPasswordFromLink({ token, newPassword: NEW_PASSWORD })).toBe(
        'invalid-link',
      )
    })

    it('ends every session of the account, and signs no browser in', async () => {
      const { store, lastResetLink, useBrowser } = await harness().seed(ACCOUNTS)
      expect(await signIn(store, ADA.email, ADA.password)).toBe('signed-in')
      await store.sendResetLink(ADA.email)
      const token = mailedLink(lastResetLink, ADA.email)

      useBrowser('where the link is opened')
      expect(await store.setPasswordFromLink({ token, newPassword: NEW_PASSWORD })).toBe('set')

      expect(await isSignedInHere(store)).toBe(false)
      useBrowser('first')
      expect(await isSignedInHere(store)).toBe(false)
    })

    it('unlocks a locked account', async () => {
      const { store, lastResetLink } = await harness().seed(ACCOUNTS)
      await lockOut(store, ADA.email)
      await store.sendResetLink(ADA.email)
      const token = mailedLink(lastResetLink, ADA.email)

      expect(await store.setPasswordFromLink({ token, newPassword: NEW_PASSWORD })).toBe('set')

      expect(await signIn(store, ADA.email, NEW_PASSWORD)).toBe('signed-in')
    })

    it('rejects a password it won’t take, and the link still works', async () => {
      const { store, lastResetLink } = await harness().seed(ACCOUNTS)
      await store.sendResetLink(ADA.email)
      const token = mailedLink(lastResetLink, ADA.email)

      expect(await store.setPasswordFromLink({ token, newPassword: '' })).toBe('rejected')

      expect(await signIn(store, ADA.email, ADA.password)).toBe('signed-in')
      expect(await store.setPasswordFromLink({ token, newPassword: NEW_PASSWORD })).toBe('set')
    })
  })
}
