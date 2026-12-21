import { describe, expect, it } from 'vitest'

import { SOCIAL_FLOW_TTL_MS } from '../../domain/socialCookies'
import type { AccountStoreHarness } from '../accountStoreContract'
import { googleFlow } from '../googleFixtures'
import { ACCOUNTS, ADA, MINUTE } from './fixtures'

/**
 * The contract's cases on the sign-ins a browser started with a provider (#1898): a flow is taken
 * back only in the browser that remembered it, once, within its lifetime, unchanged, and taking it
 * uses the browser's copy up whatever it answers, so a copied or replayed flow finds nothing.
 */
export function describeSignInFlows(harness: () => AccountStoreHarness) {
  describe('the sign-ins a browser started with a provider', () => {
    /** The store, answering the first browser, with no flow anywhere. */
    const seeded = async () => harness().seed(ACCOUNTS)

    it('gives a browser back the flow it started, unchanged, once', async () => {
      const { signInFlows } = await seeded()
      const now = new Date()
      const flow = googleFlow()
      await signInFlows.rememberInThisBrowser(flow, now)

      expect(await signInFlows.takeFromThisBrowser(now)).toEqual(flow)
      expect(await signInFlows.takeFromThisBrowser(now)).toBeNull()
    })

    it('keeps the account a connecting flow is bound to', async () => {
      const { signInFlows, idOf } = await seeded()
      const now = new Date()
      const flow = googleFlow(idOf(ADA.email))
      await signInFlows.rememberInThisBrowser(flow, now)

      expect(await signInFlows.takeFromThisBrowser(now)).toEqual(flow)
    })

    it('gives nothing to a browser that started none', async () => {
      const { signInFlows } = await seeded()

      expect(await signInFlows.takeFromThisBrowser(new Date())).toBeNull()
    })

    it('gives another browser nothing, and leaves the flow for its own', async () => {
      const { signInFlows, useBrowser } = await seeded()
      const now = new Date()
      const flow = googleFlow()
      await signInFlows.rememberInThisBrowser(flow, now)

      useBrowser('another')
      expect(await signInFlows.takeFromThisBrowser(now)).toBeNull()

      useBrowser('first')
      expect(await signInFlows.takeFromThisBrowser(now)).toEqual(flow)
    })

    it('gives nothing once its time has run out, and uses the browser’s copy up', async () => {
      const { signInFlows } = await seeded()
      const started = new Date()
      await signInFlows.rememberInThisBrowser(googleFlow(), started)
      const late = new Date(started.getTime() + SOCIAL_FLOW_TTL_MS)

      expect(await signInFlows.takeFromThisBrowser(late)).toBeNull()
      expect(await signInFlows.takeFromThisBrowser(started)).toBeNull()
    })

    it('lives its whole lifetime: a moment before the end it is still given back', async () => {
      const { signInFlows } = await seeded()
      const started = new Date()
      const flow = googleFlow()
      await signInFlows.rememberInThisBrowser(flow, started)
      const almost = new Date(started.getTime() + SOCIAL_FLOW_TTL_MS - MINUTE)

      expect(await signInFlows.takeFromThisBrowser(almost)).toEqual(flow)
    })

    it('holds one flow per browser: a new one replaces the one before', async () => {
      const { signInFlows } = await seeded()
      const now = new Date()
      const [older, newer] = [googleFlow(), googleFlow()]
      await signInFlows.rememberInThisBrowser(older, now)
      await signInFlows.rememberInThisBrowser(newer, now)

      expect(await signInFlows.takeFromThisBrowser(now)).toEqual(newer)
      expect(await signInFlows.takeFromThisBrowser(now)).toBeNull()
    })
  })
}
