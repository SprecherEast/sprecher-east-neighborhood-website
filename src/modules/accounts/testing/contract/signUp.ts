import { describe, expect, it, vi } from 'vitest'

import { VERIFICATION_RESENDS } from '../../domain/verificationResends'
import type { AccountStoreHarness } from '../accountStoreContract'
import {
  ACCOUNTS,
  ADA,
  mailedLink,
  NEW_PASSWORD,
  NEWCOMER,
  NOBODY,
  signIn,
  UNCONFIRMED,
} from './fixtures'

const MINUTE = 60_000

/**
 * The contract's cases on signing up: what a new account is, that a taken address changes nothing,
 * its link included, what removing an unfinished sign-up leaves, and how a confirmation link is
 * sent again. Opening a link is in `confirmation.ts`.
 */
export function describeSignUp(harness: () => AccountStoreHarness) {
  describe('signing up', () => {
    it('makes an unconfirmed account that is mailed its link and can’t sign in yet', async () => {
      const { store, signUps, lastConfirmationLink } = await harness().seed(ACCOUNTS)

      expect(await signUps.createGuestAccount(NEWCOMER)).toBe('created')

      const token = mailedLink(lastConfirmationLink, NEWCOMER.email)
      // The first link keeps the password the sign-up chose
      expect(await signUps.findPendingConfirmation(token)).toMatchObject({ setsPassword: false })
      expect(await signIn(store, NEWCOMER.email, NEWCOMER.newPassword)).toBe('refused')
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

    it('leaves a taken address’s unconfirmed link working, with its own password', async () => {
      const { store, signUps, lastConfirmationLink } = await harness().seed(ACCOUNTS)
      await signUps.createGuestAccount(NEWCOMER)
      const token = mailedLink(lastConfirmationLink, NEWCOMER.email)

      const again = { ...NEWCOMER, name: 'Someone Else', newPassword: NEW_PASSWORD }
      expect(await signUps.createGuestAccount(again)).toBe('address-taken')

      expect(lastConfirmationLink(NEWCOMER.email)).toBe(token)
      expect(await signUps.findPendingConfirmation(token)).toMatchObject({ setsPassword: false })
      expect(await signUps.confirm(token)).toBe('confirmed')
      expect(await signIn(store, NEWCOMER.email, NEW_PASSWORD)).toBe('refused')
      expect(await signIn(store, NEWCOMER.email, NEWCOMER.newPassword)).toBe('signed-in')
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
      const { store, signUps, lastConfirmationLink } = await harness().seed(ACCOUNTS)
      // The seeded accounts are a minute older than the sign-up below
      vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + MINUTE })
      const since = new Date()
      await signUps.createGuestAccount(NEWCOMER)
      await signUps.confirm(mailedLink(lastConfirmationLink, NEWCOMER.email))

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
      const { signUps, lastConfirmationLink } = await harness().seed(ACCOUNTS)
      await signUps.createGuestAccount(NEWCOMER)
      const first = mailedLink(lastConfirmationLink, NEWCOMER.email)

      expect(await signUps.resendConfirmationLink(NEWCOMER.email, new Date())).toBe('sent')

      const second = mailedLink(lastConfirmationLink, NEWCOMER.email)
      expect(second).not.toBe(first)
      expect(await signUps.findPendingConfirmation(second)).toMatchObject({ setsPassword: true })
      expect(await signUps.findPendingConfirmation(first)).toBeNull()
      expect(await signUps.confirm(first)).toBe('invalid-link')
      expect(await signUps.confirm(second)).toBe('confirmed')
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
