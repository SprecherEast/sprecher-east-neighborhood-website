import { describe, expect, it } from 'vitest'

import { PENDING_LINK_TTL_MS } from '../../domain/googleLink'
import type { AccountStoreHarness } from '../accountStoreContract'
import { googleAnswerFor } from '../googleFixtures'
import { ACCOUNTS, ADA, GRACE, MINUTE } from './fixtures'

/**
 * The contract's cases on Google's answers parked for the password step (#1896, #1898): an answer
 * opened for a browser is the one taken there, open and taken only in that browser, once, within
 * its lifetime, and a take uses up the browser's copy whatever it answers.
 */
export function describePendingLinks(harness: () => AccountStoreHarness) {
  describe('Google’s answers parked for the password step', () => {
    /** The store, answering the first browser, with nothing parked anywhere. */
    const seeded = async () => harness().seed(ACCOUNTS)

    it('is open in the browser it was opened for, then taken once, with what Google said', async () => {
      const { pendingLinks } = await seeded()
      const now = new Date()
      const answer = googleAnswerFor(ADA.email)
      await pendingLinks.openForThisBrowser(answer, now)

      expect(await pendingLinks.isOpenForThisBrowser(now)).toBe(true)
      expect(await pendingLinks.takeForThisBrowser(now)).toEqual(answer)

      expect(await pendingLinks.isOpenForThisBrowser(now)).toBe(false)
      expect(await pendingLinks.takeForThisBrowser(now)).toBeNull()
    })

    it('is neither open nor taken in a browser that holds none', async () => {
      const { pendingLinks } = await seeded()
      const now = new Date()

      expect(await pendingLinks.isOpenForThisBrowser(now)).toBe(false)
      expect(await pendingLinks.takeForThisBrowser(now)).toBeNull()
    })

    it('can’t be taken from another browser, which leaves it for its own', async () => {
      const { pendingLinks, useBrowser } = await seeded()
      const now = new Date()
      const answer = googleAnswerFor(ADA.email)
      await pendingLinks.openForThisBrowser(answer, now)

      useBrowser('another')
      expect(await pendingLinks.isOpenForThisBrowser(now)).toBe(false)
      expect(await pendingLinks.takeForThisBrowser(now)).toBeNull()

      useBrowser('first')
      expect(await pendingLinks.takeForThisBrowser(now)).toEqual(answer)
    })

    it('is closed and none once its time has run out, and the browser’s copy is used up', async () => {
      const { pendingLinks } = await seeded()
      const parked = new Date()
      await pendingLinks.openForThisBrowser(googleAnswerFor(ADA.email), parked)
      const late = new Date(parked.getTime() + PENDING_LINK_TTL_MS)

      expect(await pendingLinks.isOpenForThisBrowser(late)).toBe(false)
      expect(await pendingLinks.takeForThisBrowser(late)).toBeNull()
      expect(await pendingLinks.takeForThisBrowser(parked)).toBeNull()
    })

    it('lives its whole lifetime: a moment before the end it is still open and taken', async () => {
      const { pendingLinks } = await seeded()
      const parked = new Date()
      const answer = googleAnswerFor(ADA.email)
      await pendingLinks.openForThisBrowser(answer, parked)
      const almost = new Date(parked.getTime() + PENDING_LINK_TTL_MS - MINUTE)

      expect(await pendingLinks.isOpenForThisBrowser(almost)).toBe(true)
      expect(await pendingLinks.takeForThisBrowser(almost)).toEqual(answer)
    })

    it('holds one answer per browser: a new one replaces the one before', async () => {
      const { pendingLinks } = await seeded()
      const now = new Date()
      const [older, newer] = [googleAnswerFor(ADA.email), googleAnswerFor(GRACE.email)]
      await pendingLinks.openForThisBrowser(older, now)
      await pendingLinks.openForThisBrowser(newer, now)

      expect(await pendingLinks.takeForThisBrowser(now)).toEqual(newer)
      expect(await pendingLinks.takeForThisBrowser(now)).toBeNull()
    })

    it('answers one of several takes made at once', async () => {
      const { pendingLinks } = await seeded()
      const now = new Date()
      const answer = googleAnswerFor(ADA.email)
      await pendingLinks.openForThisBrowser(answer, now)

      const takes = await Promise.all(
        Array.from({ length: 3 }, () => pendingLinks.takeForThisBrowser(now)),
      )

      expect(takes.filter(Boolean)).toEqual([answer])
    })
  })
}
