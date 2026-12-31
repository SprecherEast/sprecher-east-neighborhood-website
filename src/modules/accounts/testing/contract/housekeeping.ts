import { describe, expect, it } from 'vitest'

import { PENDING_LINK_TTL_MS } from '../../domain/googleLink'
import { CHALLENGE_TTL_MS } from '../../domain/passkeys'
import type { AccountStoreHarness } from '../accountStoreContract'
import { googleAnswerFor } from '../googleFixtures'
import { newChallenge } from '../passkeyFixtures'
import { ACCOUNTS, ADA, GRACE, MINUTE, NOBODY, UNCONFIRMED } from './fixtures'

/**
 * The contract's cases on the checks and clean-up of the CMS hooks and retention tasks (#1902):
 * the first account is first only while none is stored; only an unconfirmed account awaits
 * confirmation; only addresses an account uses come back; forgetting an account's passkeys takes
 * its passkeys and challenges and no one else's; and a sweep takes the rows whose time ran out
 * before it, used or not, and leaves every live one, the rest of the store untouched.
 */
export function describeHousekeeping(harness: () => AccountStoreHarness) {
  describe('the CMS hooks’ checks and clean-up', () => {
    it('counts the first account as first only while the store holds none', async () => {
      expect(await (await harness().seed([])).housekeeping.isFirstAccount()).toBe(true)
      expect(await (await harness().seed([ADA])).housekeeping.isFirstAccount()).toBe(false)
      expect(await (await harness().seed(ACCOUNTS)).housekeeping.isFirstAccount()).toBe(false)
    })

    it('says an unconfirmed account awaits confirmation, in any case, and no other', async () => {
      const { housekeeping } = await harness().seed(ACCOUNTS)

      expect(await housekeeping.isAwaitingConfirmation(UNCONFIRMED.email)).toBe(true)
      expect(await housekeeping.isAwaitingConfirmation(UNCONFIRMED.email.toUpperCase())).toBe(true)
      expect(await housekeeping.isAwaitingConfirmation(` ${UNCONFIRMED.email} `)).toBe(true)
      expect(await housekeeping.isAwaitingConfirmation(ADA.email)).toBe(false)
      expect(await housekeeping.isAwaitingConfirmation(NOBODY)).toBe(false)
    })

    it('answers only the addresses an account uses, confirmed or not', async () => {
      const { housekeeping } = await harness().seed(ACCOUNTS)

      const kept = await housekeeping.addressesWithAccounts([ADA.email, NOBODY, UNCONFIRMED.email])
      expect([...kept].sort()).toEqual([ADA.email, UNCONFIRMED.email].sort())
      expect((await housekeeping.addressesWithAccounts([])).size).toBe(0)
      expect((await housekeeping.addressesWithAccounts([NOBODY])).size).toBe(0)
    })

    it('forgets an account’s passkeys and challenges, and no one else’s', async () => {
      const seeded = await harness().seed(ACCOUNTS)
      const { housekeeping, passkeys, challenges, useBrowser, idOf, addPasskey } = seeded
      const [ada, grace] = [idOf(ADA.email), idOf(GRACE.email)]
      const now = new Date()
      await addPasskey(ada, 'Ada phone')
      await addPasskey(grace, 'Grace laptop')
      const [adas, graces, anyones] = [newChallenge(), newChallenge(), newChallenge()]
      await challenges.issue({ purpose: 'add', challenge: adas, account: ada, now })
      useBrowser('another')
      await challenges.issue({ purpose: 'add', challenge: graces, account: grace, now })
      useBrowser('third')
      await challenges.issue({ purpose: 'sign-in', challenge: anyones, account: null, now })

      await housekeeping.forgetPasskeysOf(ada)

      expect(await passkeys.listFor(ada)).toEqual([])
      expect((await passkeys.listFor(grace)).map(({ label }) => label)).toEqual(['Grace laptop'])
      expect(await challenges.takeForThisBrowser({ purpose: 'sign-in', now })).toMatchObject({
        challenge: anyones,
      })
      useBrowser('another')
      expect(await challenges.takeForThisBrowser({ purpose: 'add', now })).toEqual({
        challenge: graces,
        account: grace,
      })
      useBrowser('first')
      expect(await challenges.takeForThisBrowser({ purpose: 'add', now })).toBeNull()
    })

    it('sweeps the challenges whose time ran out, keeps live ones and touches nothing else', async () => {
      const { housekeeping, challenges, passkeys, store, useBrowser, idOf, addPasskey } =
        await harness().seed(ACCOUNTS)
      const ada = idOf(ADA.email)
      await addPasskey(ada, 'Ada phone')
      const start = Date.now()
      const at = (ms: number) => new Date(start + ms)
      // Expired at the sweep; live after it; expiring exactly at it, which waits one sweep
      const live = newChallenge()
      await challenges.issue({
        purpose: 'add',
        challenge: newChallenge(),
        account: ada,
        now: at(0),
      })
      useBrowser('another')
      await challenges.issue({ purpose: 'add', challenge: live, account: ada, now: at(4 * MINUTE) })
      useBrowser('third')
      await challenges.issue({
        purpose: 'sign-in',
        challenge: newChallenge(),
        account: null,
        now: at(MINUTE),
      })
      const sweep = at(MINUTE + CHALLENGE_TTL_MS)

      expect(await housekeeping.deleteExpiredChallenges(sweep)).toBe(1)
      expect(await housekeeping.deleteExpiredChallenges(sweep)).toBe(0)
      expect(await housekeeping.deleteExpiredChallenges(new Date(sweep.getTime() + 1))).toBe(1)

      useBrowser('another')
      expect(await challenges.takeForThisBrowser({ purpose: 'add', now: sweep })).toMatchObject({
        challenge: live,
      })
      expect(await passkeys.listFor(ada)).toHaveLength(1)
      expect(await store.emailOf(ada)).toBe(ADA.email)
    })

    it('sweeps a used challenge like an unused one: gone once expired, kept while live', async () => {
      const { housekeeping, challenges, useBrowser, idOf } = await harness().seed(ACCOUNTS)
      const ada = idOf(ADA.email)
      const start = Date.now()
      const at = (ms: number) => new Date(start + ms)
      // Each taken as soon as it is issued: used, then expiring at its usual time
      const issueAndTake = async (now: Date) => {
        await challenges.issue({ purpose: 'add', challenge: newChallenge(), account: ada, now })
        expect(await challenges.takeForThisBrowser({ purpose: 'add', now })).not.toBeNull()
      }
      await issueAndTake(at(0))
      useBrowser('another')
      await issueAndTake(at(4 * MINUTE))
      const sweep = at(CHALLENGE_TTL_MS + 1)

      // The first, used and expired, goes; the second, used but live, stays until its time runs out
      expect(await housekeeping.deleteExpiredChallenges(sweep)).toBe(1)
      expect(await housekeeping.deleteExpiredChallenges(sweep)).toBe(0)
      expect(
        await housekeeping.deleteExpiredChallenges(at(4 * MINUTE + CHALLENGE_TTL_MS + 1)),
      ).toBe(1)
    })

    it('sweeps Google’s parked answers whose time ran out and keeps live ones', async () => {
      const { housekeeping, pendingLinks, useBrowser } = await harness().seed(ACCOUNTS)
      const start = Date.now()
      const at = (ms: number) => new Date(start + ms)
      const live = googleAnswerFor(GRACE.email)
      await pendingLinks.openForThisBrowser(googleAnswerFor(ADA.email), at(0))
      useBrowser('another')
      await pendingLinks.openForThisBrowser(live, at(5 * MINUTE))
      useBrowser('third')
      await pendingLinks.openForThisBrowser(googleAnswerFor(ADA.email), at(MINUTE))
      const sweep = at(MINUTE + PENDING_LINK_TTL_MS)

      expect(await housekeeping.deleteExpiredLinkRequests(sweep)).toBe(1)
      expect(await housekeeping.deleteExpiredLinkRequests(sweep)).toBe(0)
      expect(await housekeeping.deleteExpiredLinkRequests(new Date(sweep.getTime() + 1))).toBe(1)

      useBrowser('another')
      expect(await pendingLinks.takeForThisBrowser(sweep)).toEqual(live)
    })
  })
}
