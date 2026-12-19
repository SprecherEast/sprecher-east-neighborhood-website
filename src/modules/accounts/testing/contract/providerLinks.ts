import { describe, expect, it } from 'vitest'

import type { AccountStoreHarness } from '../accountStoreContract'
import { GOOGLE, newGoogleSubject } from '../googleFixtures'
import { NEVER_GIVEN_ACCOUNT } from '../passkeyFixtures'
import { ACCOUNTS, ADA, GRACE, signInAs } from './fixtures'

/**
 * The contract's cases on the accounts' provider links (#1895): an account with no link is not
 * linked and has nothing to remove; a link is that account's alone; removing it answers yes once,
 * then no, also for removals made at once, and leaves other accounts' links as they were; and the
 * identity removed can be linked again.
 */
export function describeProviderLinks(harness: () => AccountStoreHarness) {
  describe('the accounts’ provider links', () => {
    /** Ada signed in in the first browser and Grace in another, neither with a link. */
    async function adaAndGrace() {
      const seeded = await harness().seed(ACCOUNTS)
      const grace = await signInAs(seeded, 'another', GRACE)
      const ada = await signInAs(seeded, 'first', ADA)
      return { ...seeded, ada, grace }
    }

    it('answers not linked, and removes nothing, for an account with no link', async () => {
      const { providerLinks, ada } = await adaAndGrace()

      expect(await providerLinks.isLinked(ada, GOOGLE)).toBe(false)
      expect(await providerLinks.unlink(ada, GOOGLE)).toBe(false)
      expect(await providerLinks.isLinked(NEVER_GIVEN_ACCOUNT, GOOGLE)).toBe(false)
      expect(await providerLinks.unlink(NEVER_GIVEN_ACCOUNT, GOOGLE)).toBe(false)
    })

    it('answers linked for the account a link was made for, and for no other', async () => {
      const { providerLinks, linkProvider, ada, grace } = await adaAndGrace()

      await linkProvider(ada, GOOGLE, newGoogleSubject())

      expect(await providerLinks.isLinked(ada, GOOGLE)).toBe(true)
      expect(await providerLinks.isLinked(grace, GOOGLE)).toBe(false)
    })

    it('removes the account’s own link once, and leaves another account’s', async () => {
      const { providerLinks, linkProvider, ada, grace } = await adaAndGrace()
      await linkProvider(ada, GOOGLE, newGoogleSubject())
      await linkProvider(grace, GOOGLE, newGoogleSubject())

      expect(await providerLinks.unlink(ada, GOOGLE)).toBe(true)
      expect(await providerLinks.unlink(ada, GOOGLE)).toBe(false)

      expect(await providerLinks.isLinked(ada, GOOGLE)).toBe(false)
      expect(await providerLinks.isLinked(grace, GOOGLE)).toBe(true)
    })

    it('answers yes to one of several removals made at once', async () => {
      const { providerLinks, linkProvider, ada } = await adaAndGrace()
      await linkProvider(ada, GOOGLE, newGoogleSubject())

      const removals = await Promise.all(
        Array.from({ length: 3 }, () => providerLinks.unlink(ada, GOOGLE)),
      )

      expect(removals.filter(Boolean)).toHaveLength(1)
      expect(await providerLinks.isLinked(ada, GOOGLE)).toBe(false)
    })

    it('lets the identity it removed be linked again', async () => {
      const { providerLinks, linkProvider, ada } = await adaAndGrace()
      const subject = newGoogleSubject()
      await linkProvider(ada, GOOGLE, subject)
      await providerLinks.unlink(ada, GOOGLE)

      await linkProvider(ada, GOOGLE, subject)

      expect(await providerLinks.isLinked(ada, GOOGLE)).toBe(true)
    })
  })
}
