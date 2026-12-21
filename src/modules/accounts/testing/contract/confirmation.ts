import { describe, expect, it } from 'vitest'

import type { SignUpStore } from '../../domain/signUpPorts'
import type { AccountStoreHarness } from '../accountStoreContract'
import { ACCOUNTS, mailedLink, NEW_PASSWORD, NEWCOMER, signIn, UNKNOWN_LINK } from './fixtures'

/** Someone else signing up, whose link must stay theirs. */
const NEIGHBOR = { ...NEWCOMER, name: 'Next Door', email: 'next-door@example.com' }

/** The link's pending confirmation, which the case expects the store to hold. */
async function pendingFor(signUps: SignUpStore, token: string) {
  const pending = await signUps.findPendingConfirmation(token)
  if (!pending) throw new Error('No account waits for this link')
  return pending
}

/**
 * The contract's cases on opening a confirmation link (#1886): a link the store never mailed finds
 * and confirms nothing; a link confirms its account once, which can then sign in; a resent link
 * sets the password it is given first, and no other link does, nor one whose account is confirmed
 * or gone; and only the link that confirmed an account, once remembered, is known as confirmed.
 * The verify page's own checks (the button, the robot check, asking for the password) are the use
 * case's, not the store's.
 */
export function describeConfirmation(harness: () => AccountStoreHarness) {
  describe('confirming an account from its link', () => {
    it('finds nothing for a link it never mailed, and confirms nothing', async () => {
      const { signUps } = await harness().seed(ACCOUNTS)

      expect(await signUps.findPendingConfirmation(UNKNOWN_LINK)).toBeNull()
      expect(await signUps.wasConfirmedWith(UNKNOWN_LINK)).toBe(false)
      expect(await signUps.setPasswordBeforeConfirming(UNKNOWN_LINK, NEW_PASSWORD)).toBe(
        'invalid-link',
      )
      expect(await signUps.confirm(UNKNOWN_LINK)).toBe('invalid-link')
    })

    it('confirms the account once, which can then sign in, and the link is dead after', async () => {
      const { store, signUps, lastConfirmationLink } = await harness().seed(ACCOUNTS)
      await signUps.createGuestAccount(NEWCOMER)
      const token = mailedLink(lastConfirmationLink, NEWCOMER.email)

      expect(await signUps.findPendingConfirmation(token)).toMatchObject({ setsPassword: false })
      expect(await signUps.confirm(token)).toBe('confirmed')

      expect(await signIn(store, NEWCOMER.email, NEWCOMER.newPassword)).toBe('signed-in')
      expect(await signUps.findPendingConfirmation(token)).toBeNull()
      expect(await signUps.confirm(token)).toBe('invalid-link')
    })

    it('has a resent link set the password it is given, which becomes the account’s', async () => {
      const { store, signUps, lastConfirmationLink, useBrowser } = await harness().seed(ACCOUNTS)
      await signUps.createGuestAccount(NEWCOMER)
      await signUps.resendConfirmationLink(NEWCOMER.email, new Date())
      const token = mailedLink(lastConfirmationLink, NEWCOMER.email)

      expect(await signUps.findPendingConfirmation(token)).toMatchObject({ setsPassword: true })
      expect(await signUps.setPasswordBeforeConfirming(token, NEW_PASSWORD)).toBe('set')
      // The password is chosen: the link now only confirms
      expect(await signUps.findPendingConfirmation(token)).toMatchObject({ setsPassword: false })
      expect(await signUps.confirm(token)).toBe('confirmed')

      expect(await signIn(store, NEWCOMER.email, NEW_PASSWORD)).toBe('signed-in')
      useBrowser('another')
      expect(await signIn(store, NEWCOMER.email, NEWCOMER.newPassword)).toBe('refused')
    })

    it('answers invalid-link once the account a link belonged to is gone', async () => {
      const { signUps, lastConfirmationLink } = await harness().seed(ACCOUNTS)
      const since = new Date()
      await signUps.createGuestAccount(NEWCOMER)
      await signUps.resendConfirmationLink(NEWCOMER.email, new Date())
      const token = mailedLink(lastConfirmationLink, NEWCOMER.email)

      await signUps.removeUnfinished(NEWCOMER.email, since)

      expect(await signUps.setPasswordBeforeConfirming(token, NEW_PASSWORD)).toBe('invalid-link')
      expect(await signUps.findPendingConfirmation(token)).toBeNull()
      expect(await signUps.confirm(token)).toBe('invalid-link')
    })

    it('sets no password from a resent link once its account is confirmed', async () => {
      const { store, signUps, lastConfirmationLink } = await harness().seed(ACCOUNTS)
      await signUps.createGuestAccount(NEWCOMER)
      await signUps.resendConfirmationLink(NEWCOMER.email, new Date())
      const token = mailedLink(lastConfirmationLink, NEWCOMER.email)
      expect(await signUps.confirm(token)).toBe('confirmed')

      expect(await signUps.setPasswordBeforeConfirming(token, NEW_PASSWORD)).toBe('invalid-link')
      expect(await signIn(store, NEWCOMER.email, NEW_PASSWORD)).toBe('refused')
      expect(await signIn(store, NEWCOMER.email, NEWCOMER.newPassword)).toBe('signed-in')
    })

    it('sets no password from a first link, which then still confirms', async () => {
      const { store, signUps, lastConfirmationLink } = await harness().seed(ACCOUNTS)
      await signUps.createGuestAccount(NEWCOMER)
      const token = mailedLink(lastConfirmationLink, NEWCOMER.email)

      expect(await signUps.setPasswordBeforeConfirming(token, NEW_PASSWORD)).toBe('invalid-link')
      expect(await signUps.findPendingConfirmation(token)).toMatchObject({ setsPassword: false })
      expect(await signUps.confirm(token)).toBe('confirmed')
      expect(await signIn(store, NEWCOMER.email, NEW_PASSWORD)).toBe('refused')
      expect(await signIn(store, NEWCOMER.email, NEWCOMER.newPassword)).toBe('signed-in')
    })

    it('knows a link as confirmed once it is remembered, and that link only', async () => {
      const { signUps, lastConfirmationLink } = await harness().seed(ACCOUNTS)
      for (const someone of [NEWCOMER, NEIGHBOR]) await signUps.createGuestAccount(someone)
      const token = mailedLink(lastConfirmationLink, NEWCOMER.email)
      const neighbors = mailedLink(lastConfirmationLink, NEIGHBOR.email)
      const { account } = await pendingFor(signUps, token)

      expect(await signUps.confirm(token)).toBe('confirmed')
      await signUps.rememberConfirmedLink(account, token)

      expect(await signUps.wasConfirmedWith(token)).toBe(true)
      for (const other of [neighbors, UNKNOWN_LINK]) {
        expect(await signUps.wasConfirmedWith(other)).toBe(false)
      }
      // The neighbor's link still waits, untouched
      expect(await signUps.findPendingConfirmation(neighbors)).toMatchObject({
        setsPassword: false,
      })
    })
  })
}
