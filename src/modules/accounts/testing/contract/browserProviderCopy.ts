import { describe, expect, it } from 'vitest'

import type { AccountStoreHarness } from '../accountStoreContract'
import { googleAnswerFor, googleFlow } from '../googleFixtures'
import { ACCOUNTS, ADA } from './fixtures'

/**
 * The contract's cases on the one copy a browser holds for a provider (#1898): a started sign-in
 * and a parked answer share it, so the later one replaces the other, and taking either uses up
 * whichever the browser holds. A new sign-in started from the password step, or a connection
 * started from the account page, ends the parked answer.
 */
export function describeBrowserProviderCopy(harness: () => AccountStoreHarness) {
  describe('the one copy a browser holds for a provider', () => {
    /** The store, answering the first browser, with nothing started or parked anywhere. */
    const seeded = async () => harness().seed(ACCOUNTS)

    it('ends a parked answer when a sign-in is started after it', async () => {
      const { pendingLinks, signInFlows } = await seeded()
      const now = new Date()
      const flow = googleFlow()
      await pendingLinks.openForThisBrowser(googleAnswerFor(ADA.email), now)
      await signInFlows.rememberInThisBrowser(flow, now)

      expect(await pendingLinks.isOpenForThisBrowser(now)).toBe(false)
      expect(await signInFlows.takeFromThisBrowser(now)).toEqual(flow)
      expect(await pendingLinks.takeForThisBrowser(now)).toBeNull()
    })

    it('ends a started sign-in when an answer is parked after it', async () => {
      const { pendingLinks, signInFlows } = await seeded()
      const now = new Date()
      await signInFlows.rememberInThisBrowser(googleFlow(), now)
      await pendingLinks.openForThisBrowser(googleAnswerFor(ADA.email), now)

      expect(await pendingLinks.isOpenForThisBrowser(now)).toBe(true)
      expect(await signInFlows.takeFromThisBrowser(now)).toBeNull()
    })

    it('uses up a parked answer when a sign-in is taken back', async () => {
      const { pendingLinks, signInFlows } = await seeded()
      const now = new Date()
      await pendingLinks.openForThisBrowser(googleAnswerFor(ADA.email), now)

      expect(await signInFlows.takeFromThisBrowser(now)).toBeNull()
      expect(await pendingLinks.isOpenForThisBrowser(now)).toBe(false)
      expect(await pendingLinks.takeForThisBrowser(now)).toBeNull()
    })

    it('uses up a started sign-in when a parked answer is taken', async () => {
      const { pendingLinks, signInFlows } = await seeded()
      const now = new Date()
      await signInFlows.rememberInThisBrowser(googleFlow(), now)

      expect(await pendingLinks.takeForThisBrowser(now)).toBeNull()
      expect(await signInFlows.takeFromThisBrowser(now)).toBeNull()
    })
  })
}
