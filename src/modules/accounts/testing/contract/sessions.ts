import { describe, expect, it, vi } from 'vitest'

import type { AccountStoreHarness } from '../accountStoreContract'
import { ACCOUNTS, ADA, EDITH, GRACE, mailedLink, MINUTE, NEW_PASSWORD, signIn } from './fixtures'

/** Ada, Grace, the unconfirmed account and Edith, a named editor. */
const WITH_EDITH = [...ACCOUNTS, EDITH]

/**
 * The contract's cases on who is signed in in this browser, when that sign-in began (#1890), and
 * signing it out (#1888).
 */
export function describeSessions(harness: () => AccountStoreHarness) {
  describe('who is signed in here, and signing out', () => {
    it('answers nobody before a sign-in, and after a refused one', async () => {
      const { store, sessions } = await harness().seed(WITH_EDITH)
      expect(await sessions.current()).toBeNull()
      expect(await sessions.signInSession()).toBeNull()

      expect(await signIn(store, ADA.email, GRACE.password)).toBe('refused')

      expect(await sessions.current()).toBeNull()
      expect(await sessions.signInSession()).toBeNull()
    })

    it('answers when this browser’s sign-in began, for the account signed in here', async () => {
      const { store, sessions } = await harness().seed(WITH_EDITH)
      const began = Date.now()
      vi.useFakeTimers({ toFake: ['Date'], now: began })
      expect(await signIn(store, ADA.email, ADA.password)).toBe('signed-in')

      // Later, still signed in: the time stays the sign-in's own
      vi.setSystemTime(began + MINUTE)

      const current = await sessions.current()
      expect(await sessions.signInSession()).toEqual({
        accountId: current?.id,
        email: ADA.email,
        signedInAt: new Date(began),
      })
    })

    it('answers each browser its own sign-in, and nobody once it signed out', async () => {
      const { store, sessions, useBrowser } = await harness().seed(WITH_EDITH)
      const began = Date.now()
      vi.useFakeTimers({ toFake: ['Date'], now: began })
      expect(await signIn(store, ADA.email, ADA.password)).toBe('signed-in')

      useBrowser('another')
      expect(await sessions.signInSession()).toBeNull()
      vi.setSystemTime(began + MINUTE)
      expect(await signIn(store, GRACE.email, GRACE.password)).toBe('signed-in')
      expect(await sessions.signInSession()).toMatchObject({
        email: GRACE.email,
        signedInAt: new Date(began + MINUTE),
      })

      useBrowser('first')
      expect(await sessions.signInSession()).toMatchObject({
        email: ADA.email,
        signedInAt: new Date(began),
      })
      await sessions.end()
      expect(await sessions.signInSession()).toBeNull()
    })

    it('answers the account signed in here, with its name, address and role', async () => {
      const { store, sessions } = await harness().seed(WITH_EDITH)

      expect(await signIn(store, EDITH.email, EDITH.password)).toBe('signed-in')

      expect(await sessions.current()).toEqual({
        id: expect.anything(),
        email: EDITH.email,
        name: EDITH.name,
        role: EDITH.role,
      })
    })

    it('answers the stored address, a guest’s role and no name for an account without one', async () => {
      const { store, sessions } = await harness().seed(WITH_EDITH)

      expect(await signIn(store, ADA.email.toUpperCase(), ADA.password)).toBe('signed-in')

      expect(await sessions.current()).toMatchObject({
        email: ADA.email,
        name: null,
        role: 'guest',
      })
    })

    it('answers each account by its own id', async () => {
      const { store, sessions, useBrowser } = await harness().seed(WITH_EDITH)
      expect(await signIn(store, ADA.email, ADA.password)).toBe('signed-in')
      const ada = await sessions.current()

      useBrowser('another')
      expect(await signIn(store, GRACE.email, GRACE.password)).toBe('signed-in')
      const grace = await sessions.current()

      expect(ada?.email).toBe(ADA.email)
      expect(grace?.email).toBe(GRACE.email)
      expect(grace?.id).not.toEqual(ada?.id)
    })

    it('signs this browser out, and signing out again is fine', async () => {
      const { store, sessions } = await harness().seed(WITH_EDITH)
      expect(await signIn(store, ADA.email, ADA.password)).toBe('signed-in')

      await sessions.end()
      expect(await sessions.current()).toBeNull()
      await sessions.end()

      expect(await sessions.current()).toBeNull()
      // The account itself is untouched: it signs in again
      expect(await signIn(store, ADA.email, ADA.password)).toBe('signed-in')
    })

    it('signs out a browser where nobody is signed in, changing nothing', async () => {
      const { store, sessions, useBrowser } = await harness().seed(WITH_EDITH)
      expect(await signIn(store, ADA.email, ADA.password)).toBe('signed-in')

      useBrowser('another')
      await sessions.end()

      useBrowser('first')
      expect((await sessions.current())?.email).toBe(ADA.email)
    })

    it('keeps a sign-in to its own browser, and a sign-out too', async () => {
      const { store, sessions, useBrowser } = await harness().seed(WITH_EDITH)
      expect(await signIn(store, ADA.email, ADA.password)).toBe('signed-in')

      useBrowser('another')
      expect(await sessions.current()).toBeNull()
      // The same account in a second browser: signing that one out leaves the first signed in
      expect(await signIn(store, ADA.email, ADA.password)).toBe('signed-in')
      await sessions.end()
      expect(await sessions.current()).toBeNull()

      useBrowser('first')
      expect((await sessions.current())?.email).toBe(ADA.email)
    })

    it('answers nobody once a reset from a link ended the session', async () => {
      const { store, sessions, lastResetLink } = await harness().seed(WITH_EDITH)
      expect(await signIn(store, ADA.email, ADA.password)).toBe('signed-in')

      await store.sendResetLink(ADA.email)
      const token = mailedLink(lastResetLink, ADA.email)
      expect(await store.setPasswordFromLink({ token, newPassword: NEW_PASSWORD })).toBe('set')

      expect(await sessions.current()).toBeNull()
      expect(await sessions.signInSession()).toBeNull()
      await sessions.end()
      expect(await sessions.current()).toBeNull()
    })
  })
}
