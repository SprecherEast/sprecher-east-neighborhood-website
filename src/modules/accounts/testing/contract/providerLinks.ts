import { describe, expect, it } from 'vitest'

import type { AccountStoreHarness } from '../accountStoreContract'
import { GOOGLE, newGoogleSubject } from '../googleFixtures'
import { NEVER_GIVEN_ACCOUNT } from '../passkeyFixtures'
import { ACCOUNTS, ADA, EDITH, GRACE, signInAs } from './fixtures'

/**
 * The contract's cases on the accounts' provider links (#1895, #1896): an account with no link is
 * not linked and has nothing to remove; a link is that account's alone; linking answers yes only
 * while the account has none and no account holds the identity, so an identity is never moved
 * from one account to another, and of several accounts that link one identity at once exactly
 * one gets it; removing it answers yes once, then no, also for removals made at once, and leaves
 * other accounts' links as they were; and the identity removed can be linked again.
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

    it('answers the account an identity is linked to, and none for an identity on no account', async () => {
      const { providerLinks, linkProvider, ada } = await adaAndGrace()
      const subject = newGoogleSubject()

      expect(await providerLinks.accountLinkedTo(GOOGLE, subject)).toBeNull()
      await linkProvider(ada, GOOGLE, subject)

      expect(await providerLinks.accountLinkedTo(GOOGLE, subject)).toBe(ada)
      expect(await providerLinks.accountLinkedTo(GOOGLE, newGoogleSubject())).toBeNull()
    })

    it('links an identity to an account with none, and answers no once it has one', async () => {
      const { providerLinks, ada } = await adaAndGrace()
      const subject = newGoogleSubject()

      expect(await providerLinks.link(ada, GOOGLE, subject)).toBe(true)
      expect(await providerLinks.link(ada, GOOGLE, newGoogleSubject())).toBe(false)

      expect(await providerLinks.isLinked(ada, GOOGLE)).toBe(true)
      expect(await providerLinks.accountLinkedTo(GOOGLE, subject)).toBe(ada)
    })

    it('never moves an identity another account holds, and changes nothing then', async () => {
      const { providerLinks, linkProvider, ada, grace } = await adaAndGrace()
      const subject = newGoogleSubject()
      await linkProvider(ada, GOOGLE, subject)

      expect(await providerLinks.link(grace, GOOGLE, subject)).toBe(false)

      expect(await providerLinks.accountLinkedTo(GOOGLE, subject)).toBe(ada)
      expect(await providerLinks.isLinked(grace, GOOGLE)).toBe(false)
    })

    it('links nothing to an account it never gave', async () => {
      const { providerLinks } = await adaAndGrace()
      const subject = newGoogleSubject()

      expect(await providerLinks.link(NEVER_GIVEN_ACCOUNT, GOOGLE, subject)).toBe(false)

      expect(await providerLinks.accountLinkedTo(GOOGLE, subject)).toBeNull()
    })

    it('answers yes to one of several links to an account made at once', async () => {
      const { providerLinks, ada } = await adaAndGrace()

      const links = await Promise.all(
        Array.from({ length: 3 }, () => providerLinks.link(ada, GOOGLE, newGoogleSubject())),
      )

      expect(links.filter(Boolean)).toHaveLength(1)
    })

    it('links one identity to one of several accounts that link it at once', async () => {
      const seeded = await harness().seed([...ACCOUNTS, EDITH])
      const accounts = [
        await signInAs(seeded, 'first', ADA),
        await signInAs(seeded, 'another', GRACE),
        await signInAs(seeded, 'third', EDITH),
      ]
      const subject = newGoogleSubject()

      const links = await Promise.all(
        accounts.map((account) => seeded.providerLinks.link(account, GOOGLE, subject)),
      )

      expect(links.filter(Boolean)).toHaveLength(1)
      const winner = accounts[links.indexOf(true)]
      expect(await seeded.providerLinks.accountLinkedTo(GOOGLE, subject)).toBe(winner)
      for (const account of accounts) {
        expect(await seeded.providerLinks.isLinked(account, GOOGLE)).toBe(account === winner)
      }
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
