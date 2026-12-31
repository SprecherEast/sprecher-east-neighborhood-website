import { describe, expect, it } from 'vitest'

import type { AccountStoreHarness } from '../accountStoreContract'
import { GOOGLE, newGoogleSubject } from '../googleFixtures'
import { ACCOUNTS, ADA, NEWCOMER, signIn, WRONG_PASSWORD } from './fixtures'

/** What Google said about the newcomer: a new identity, the address it verified and a name. */
const newcomer = (name: string | null = NEWCOMER.name) => ({
  provider: GOOGLE,
  subject: newGoogleSubject(),
  email: NEWCOMER.email,
  name,
})

/**
 * The contract's cases on the account a provider's identity makes (#1898): a confirmed guest,
 * linked to that identity, with the provider's name and no password anyone can sign in with,
 * mailed nothing and signed in nowhere; and none at all for an address or an identity another
 * account holds.
 */
export function describeProviderAccounts(harness: () => AccountStoreHarness) {
  describe('accounts made from a provider’s identity', () => {
    it('makes a confirmed guest linked to the identity, mailed nothing, signed in nowhere', async () => {
      const seeded = await harness().seed(ACCOUNTS)
      const { store, providerLinks, sessions, lastConfirmationLink, lastResetLink } = seeded
      const google = newcomer()

      const account = await store.createConfirmedFromProvider(google)

      expect(await store.signInStanding(account)).toEqual({
        role: 'guest',
        verified: true,
        lockedUntil: null,
      })
      expect(await providerLinks.accountLinkedTo(GOOGLE, google.subject)).toBe(account)
      expect(await store.findByEmail(NEWCOMER.email)).toMatchObject({ account })
      expect(lastConfirmationLink(NEWCOMER.email)).toBeNull()
      expect(lastResetLink(NEWCOMER.email)).toBeNull()
      expect(await sessions.current()).toBeNull()
    })

    it('gives the account no password anyone can sign in with', async () => {
      const { store } = await harness().seed(ACCOUNTS)

      await store.createConfirmedFromProvider(newcomer())

      expect(await store.isPasswordFor(NEWCOMER.email, WRONG_PASSWORD)).toBe(false)
      expect(await signIn(store, NEWCOMER.email, WRONG_PASSWORD)).toBe('refused')
    })

    it('keeps the name the provider gave, or none', async () => {
      const { store, sessions } = await harness().seed(ACCOUNTS)

      await sessions.startFor(await store.createConfirmedFromProvider(newcomer('  Nia  ')), {
        rememberMe: false,
      })

      expect(await sessions.current()).toMatchObject({ email: NEWCOMER.email, name: 'Nia' })
    })

    it('makes none for an address another account uses, and links nothing', async () => {
      const { store, providerLinks, idOf } = await harness().seed(ACCOUNTS)
      const google = { ...newcomer(), email: ADA.email }

      await expect(store.createConfirmedFromProvider(google)).rejects.toThrow()

      expect(await store.findByEmail(ADA.email)).toMatchObject({ account: idOf(ADA.email) })
      expect(await providerLinks.accountLinkedTo(GOOGLE, google.subject)).toBeNull()
    })

    it('makes none for an identity another account holds, which stays on that account', async () => {
      const { store, providerLinks, linkProvider, idOf } = await harness().seed(ACCOUNTS)
      const ada = idOf(ADA.email)
      const google = newcomer()
      await linkProvider(ada, GOOGLE, google.subject)

      await expect(store.createConfirmedFromProvider(google)).rejects.toThrow()

      expect(await store.findByEmail(NEWCOMER.email)).toBeNull()
      expect(await providerLinks.accountLinkedTo(GOOGLE, google.subject)).toBe(ada)
    })
  })
}
