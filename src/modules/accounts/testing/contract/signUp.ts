import { describe, expect, it, vi } from 'vitest'

import { VERIFICATION_RESENDS } from '../../domain/verificationResends'
import type { AccountStoreHarness } from '../accountStoreContract'
import { ACCOUNTS, ADA, mailedLink, NEW_PASSWORD, NOBODY, signIn, UNCONFIRMED } from './fixtures'

const MINUTE = 60_000

/** Someone signing up with an address no account uses. */
const NEWCOMER = {
  name: 'New Neighbor',
  email: 'newcomer@example.com',
  newPassword: 'newcomer-password-for-contract',
}

/**
 * The contract's cases on signing up: what a new account is, that a taken address changes nothing,
 * what removing an unfinished sign-up leaves, and how a confirmation link is sent again.
 */
export function describeSignUp(harness: () => AccountStoreHarness) {
  describe('signing up', () => {
    it('makes an unconfirmed account that is mailed its link and can’t sign in yet', async () => {
      const { store, signUps, lastConfirmationLink, linkSetsPassword } =
        await harness().seed(ACCOUNTS)

      expect(await signUps.createGuestAccount(NEWCOMER)).toBe('created')

      const token = mailedLink(lastConfirmationLink, NEWCOMER.email)
      // The first link keeps the password the sign-up chose
      expect(await linkSetsPassword(token)).toBe(false)
      expect(await signIn(store, NEWCOMER.email, NEWCOMER.newPassword)).toBe('refused')
    })

    it('signs in with its password once its link confirms it, and the link works once', async () => {
      const { store, signUps, lastConfirmationLink, confirmWithLink } =
        await harness().seed(ACCOUNTS)
      await signUps.createGuestAccount(NEWCOMER)
      const token = mailedLink(lastConfirmationLink, NEWCOMER.email)

      expect(await confirmWithLink(token)).toBe(true)

      expect(await signIn(store, NEWCOMER.email, NEWCOMER.newPassword)).toBe('signed-in')
      expect(await confirmWithLink(token)).toBe(false)
    })

    it('answers address-taken for an address an account uses, and changes nothing', async () => {
      const { store, signUps, lastConfirmationLink, useBrowser } = await harness().seed(ACCOUNTS)

      for (const { email } of [ADA, UNCONFIRMED]) {
        const someoneElse = { name: 'Someone Else', email, newPassword: NEW_PASSWORD }
        expect(await signUps.createGuestAccount(someoneElse)).toBe('address-taken')
        expect(lastConfirmationLink(email)).toBeNull()
      }

      expect(await signIn(store, ADA.email, ADA.password)).toBe('signed-in')
      useBrowser('another')
      expect(await signIn(store, ADA.email, NEW_PASSWORD)).toBe('refused')
    })
  })

  describe('removing an unfinished sign-up', () => {
    it('deletes the unconfirmed account made since then, so the address is free again', async () => {
      const { signUps } = await harness().seed(ACCOUNTS)
      const since = new Date()
      await signUps.createGuestAccount(NEWCOMER)

      await signUps.removeUnfinished(NEWCOMER.email, since)

      expect(await signUps.createGuestAccount(NEWCOMER)).toBe('created')
    })

    it('leaves a confirmed account, and an unconfirmed one older than then', async () => {
      const { store, signUps, lastConfirmationLink, confirmWithLink } =
        await harness().seed(ACCOUNTS)
      // The seeded accounts are a minute older than the sign-up below
      vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + MINUTE })
      const since = new Date()
      await signUps.createGuestAccount(NEWCOMER)
      await confirmWithLink(mailedLink(lastConfirmationLink, NEWCOMER.email))

      for (const email of [NEWCOMER.email, UNCONFIRMED.email]) {
        await signUps.removeUnfinished(email, since)
      }
      await signUps.removeUnfinished(ADA.email, new Date(0))

      expect(await signIn(store, NEWCOMER.email, NEWCOMER.newPassword)).toBe('signed-in')
      expect(await signIn(store, ADA.email, ADA.password)).toBe('signed-in')
      const again = { ...NEWCOMER, email: UNCONFIRMED.email }
      expect(await signUps.createGuestAccount(again)).toBe('address-taken')
    })
  })

  describe('sending a confirmation link again', () => {
    it('mails a new link that replaces the old one and has whoever opens it choose the password', async () => {
      const { signUps, lastConfirmationLink, confirmWithLink, linkSetsPassword } =
        await harness().seed(ACCOUNTS)
      await signUps.createGuestAccount(NEWCOMER)
      const first = mailedLink(lastConfirmationLink, NEWCOMER.email)

      expect(await signUps.resendConfirmationLink(NEWCOMER.email, new Date())).toBe('sent')

      const second = mailedLink(lastConfirmationLink, NEWCOMER.email)
      expect(second).not.toBe(first)
      expect(await linkSetsPassword(second)).toBe(true)
      expect(await confirmWithLink(first)).toBe(false)
      expect(await confirmWithLink(second)).toBe(true)
    })

    it('sends up to the cap, then answers capped and sends nothing until the window ends', async () => {
      const { signUps, lastConfirmationLink } = await harness().seed(ACCOUNTS)
      const resend = (now: Date) => signUps.resendConfirmationLink(UNCONFIRMED.email, now)
      const now = new Date()

      for (let i = 0; i < VERIFICATION_RESENDS.perWindow; i++)
        expect(await resend(now)).toBe('sent')
      const last = lastConfirmationLink(UNCONFIRMED.email)

      expect(await resend(now)).toBe('capped')
      expect(lastConfirmationLink(UNCONFIRMED.email)).toBe(last)
      expect(await resend(new Date(now.getTime() + VERIFICATION_RESENDS.windowMs))).toBe('sent')
    })

    it('answers none for an unknown or a confirmed address, and mails nothing', async () => {
      const { signUps, lastConfirmationLink } = await harness().seed(ACCOUNTS)

      for (const email of [NOBODY, ADA.email]) {
        expect(await signUps.resendConfirmationLink(email, new Date())).toBe('none')
        expect(lastConfirmationLink(email)).toBeNull()
      }
    })
  })
}
