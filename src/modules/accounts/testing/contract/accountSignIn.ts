import { describe, expect, it, vi } from 'vitest'

import { REMEMBER_ME_LIFETIME_MS } from '../../domain/sessionLifetimes'
import type { AccountStoreHarness } from '../accountStoreContract'
import { NEVER_GIVEN_ACCOUNT } from '../passkeyFixtures'
import { ACCOUNTS, ADA, AGENT, EDITH, GRACE, lockOut, MINUTE, UNCONFIRMED } from './fixtures'

/** Ada, Grace, the unconfirmed account, Edith, a named editor, and an agent. */
const EVERYONE = [...ACCOUNTS, EDITH, AGENT]

/** Longer than a sign-in without "Keep me signed in" lasts, and far shorter than a week. */
const PAST_A_SHORT_SIGN_IN = 3 * 60 * MINUTE

/**
 * The contract's cases on signing an account in without a password, as a verified passkey does
 * (#1893): what the store says about the account's standing, which the sign-in rule reads, and the
 * session it starts for that account, in this browser only, for two hours or a week.
 */
export function describeAccountSignIn(harness: () => AccountStoreHarness) {
  describe('signing an account in without a password', () => {
    it('answers an account’s role, that it is verified and not locked, and nothing for one it doesn’t hold', async () => {
      const { store, idOf } = await harness().seed(EVERYONE)

      expect(await store.signInStanding(idOf(ADA.email))).toEqual({
        role: 'guest',
        verified: true,
        lockedUntil: null,
      })
      expect(await store.signInStanding(idOf(EDITH.email))).toMatchObject({ role: 'editor' })
      expect(await store.signInStanding(NEVER_GIVEN_ACCOUNT)).toBeNull()
    })

    it('answers an unconfirmed account as unverified, and an agent as an agent', async () => {
      const { store, idOf } = await harness().seed(EVERYONE)

      expect(await store.signInStanding(idOf(UNCONFIRMED.email))).toMatchObject({
        verified: false,
      })
      expect(await store.signInStanding(idOf(AGENT.email))).toMatchObject({ role: 'agent' })
    })

    it('answers a locked account as locked until a moment to come, and only that account', async () => {
      const { store, idOf } = await harness().seed(EVERYONE)

      await lockOut(store, ADA.email)

      const standing = await store.signInStanding(idOf(ADA.email))
      expect(standing?.lockedUntil?.getTime()).toBeGreaterThan(Date.now())
      expect(await store.signInStanding(idOf(GRACE.email))).toMatchObject({ lockedUntil: null })
    })

    it('signs this browser in to the account with a sign-in that begins now, and no other browser', async () => {
      const { sessions, idOf, useBrowser } = await harness().seed(EVERYONE)
      const began = Date.now()
      vi.useFakeTimers({ toFake: ['Date'], now: began })
      const ada = idOf(ADA.email)

      await sessions.startFor(ada, { rememberMe: false })

      expect(await sessions.current()).toMatchObject({ id: ada, email: ADA.email })
      expect(await sessions.signInSession()).toEqual({
        accountId: ada,
        email: ADA.email,
        signedInAt: new Date(began),
      })
      useBrowser('another')
      expect(await sessions.current()).toBeNull()
    })

    it('lasts two hours, or a week with "Keep me signed in"', async () => {
      const { sessions, idOf, useBrowser } = await harness().seed(EVERYONE)
      const began = Date.now()
      vi.useFakeTimers({ toFake: ['Date'], now: began })
      const ada = idOf(ADA.email)
      await sessions.startFor(ada, { rememberMe: false })
      useBrowser('another')
      await sessions.startFor(ada, { rememberMe: true })

      vi.setSystemTime(began + PAST_A_SHORT_SIGN_IN)
      expect((await sessions.current())?.email).toBe(ADA.email)
      useBrowser('first')
      expect(await sessions.current()).toBeNull()

      vi.setSystemTime(began + REMEMBER_ME_LIFETIME_MS + MINUTE)
      useBrowser('another')
      expect(await sessions.current()).toBeNull()
    })

    it('starts no session for an account it doesn’t hold', async () => {
      const { sessions } = await harness().seed(EVERYONE)

      await expect(sessions.startFor(NEVER_GIVEN_ACCOUNT, { rememberMe: false })).rejects.toThrow()

      expect(await sessions.current()).toBeNull()
    })
  })
}
