import { describe, expect, it } from 'vitest'

import { CHALLENGE_TTL_MS } from '../../domain/passkeys'
import type { AccountStoreHarness } from '../accountStoreContract'
import { newChallenge } from '../passkeyFixtures'
import { ACCOUNTS, ADA, MINUTE, signInAs } from './fixtures'

/**
 * The contract's cases on passkey challenges (#1891): a challenge is taken once, only by the
 * browser it was issued to, for its own purpose and within its lifetime, and a take uses up the
 * browser's copy whatever it answers.
 */
export function describeChallenges(harness: () => AccountStoreHarness) {
  describe('passkey challenges', () => {
    /** Ada signed in in the first browser, which the store answers. */
    async function signedInAda() {
      const seeded = await harness().seed(ACCOUNTS)
      const ada = await signInAs(seeded, 'first', ADA)
      return { ...seeded, ada }
    }

    it('is taken once, by its own browser, with the account it was issued for', async () => {
      const { challenges, ada } = await signedInAda()
      const now = new Date()
      const challenge = newChallenge()
      await challenges.issue({ purpose: 'add', challenge, account: ada, now })

      expect(await challenges.takeForThisBrowser({ purpose: 'add', now })).toEqual({
        challenge,
        account: ada,
      })
      expect(await challenges.takeForThisBrowser({ purpose: 'add', now })).toBeNull()
    })

    it('keeps a challenge issued for no account as none', async () => {
      const { challenges } = await signedInAda()
      const now = new Date()
      const challenge = newChallenge()
      await challenges.issue({ purpose: 'sign-in', challenge, account: null, now })

      expect(await challenges.takeForThisBrowser({ purpose: 'sign-in', now })).toEqual({
        challenge,
        account: null,
      })
    })

    it('can’t be taken from another browser, which leaves it for its own', async () => {
      const { challenges, useBrowser, ada } = await signedInAda()
      const now = new Date()
      const challenge = newChallenge()
      await challenges.issue({ purpose: 'add', challenge, account: ada, now })

      useBrowser('another')
      expect(await challenges.takeForThisBrowser({ purpose: 'add', now })).toBeNull()

      useBrowser('first')
      expect(await challenges.takeForThisBrowser({ purpose: 'add', now })).toMatchObject({
        challenge,
      })
    })

    it('is none for the other purpose, and the browser’s copy is used up', async () => {
      const { challenges, ada } = await signedInAda()
      const now = new Date()
      const challenge = newChallenge()
      await challenges.issue({ purpose: 'add', challenge, account: ada, now })

      expect(await challenges.takeForThisBrowser({ purpose: 'sign-in', now })).toBeNull()
      expect(await challenges.takeForThisBrowser({ purpose: 'add', now })).toBeNull()
    })

    it('is none once its time has run out, and the browser’s copy is used up', async () => {
      const { challenges, ada } = await signedInAda()
      const issued = new Date()
      const challenge = newChallenge()
      await challenges.issue({ purpose: 'add', challenge, account: ada, now: issued })
      const late = new Date(issued.getTime() + CHALLENGE_TTL_MS)

      expect(await challenges.takeForThisBrowser({ purpose: 'add', now: late })).toBeNull()
      expect(await challenges.takeForThisBrowser({ purpose: 'add', now: issued })).toBeNull()
    })

    it('lives its whole lifetime: a moment before the end it is still answered', async () => {
      const { challenges, ada } = await signedInAda()
      const issued = new Date()
      const challenge = newChallenge()
      await challenges.issue({ purpose: 'add', challenge, account: ada, now: issued })
      const almost = new Date(issued.getTime() + CHALLENGE_TTL_MS - MINUTE)

      expect(await challenges.takeForThisBrowser({ purpose: 'add', now: almost })).toMatchObject({
        challenge,
      })
    })

    it('holds one challenge per browser: a new one replaces the one before', async () => {
      const { challenges, ada } = await signedInAda()
      const now = new Date()
      const [older, newer] = [newChallenge(), newChallenge()]
      await challenges.issue({ purpose: 'add', challenge: older, account: ada, now })
      await challenges.issue({ purpose: 'add', challenge: newer, account: ada, now })

      expect(await challenges.takeForThisBrowser({ purpose: 'add', now })).toMatchObject({
        challenge: newer,
      })
      expect(await challenges.takeForThisBrowser({ purpose: 'add', now })).toBeNull()
    })
  })
}
