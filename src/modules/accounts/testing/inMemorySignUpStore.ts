import type { SignUpStore } from '../domain/signUpPorts'
import { takeResend } from '../domain/verificationResends'
import { type Held, type HeldAccounts, toKey } from './heldAccounts'

/*
 * The in-memory store's sign-ups (#1884, #1886), the adapter's `signUps`, held to the storage
 * port's contract (`contract/signUp.ts`, `contract/confirmation.ts`) like the Payload adapter:
 * unconfirmed guests whose confirmation link works once, is replaced by a resend, within the cap,
 * and is remembered once it confirmed its account.
 */

/** The fake's sign-ups, with the confirmation links it mailed, which the contract reads. */
export type InMemorySignUpStore = SignUpStore & {
  /** The token of the last confirmation link mailed to `email`, or `null` when none was. */
  lastConfirmationLink(email: string): string | null
}

/** Sign-ups on these accounts. */
export function inMemorySignUpStore(accounts: HeldAccounts): InMemorySignUpStore {
  const confirmationsMailed = new Map<string, string>()

  /** Gives the account a new confirmation link and mails it. */
  function mailConfirmation(account: Held, setsPassword: boolean) {
    account.confirmation = { token: accounts.next('confirm'), setsPassword }
    confirmationsMailed.set(account.email, account.confirmation.token)
  }

  return {
    async createGuestAccount({ name, email, newPassword }) {
      if (accounts.byEmail(email)) return 'address-taken'
      const account = accounts.hold({ name, email, password: newPassword, confirmed: false })
      mailConfirmation(account, false)
      return 'created'
    },

    async removeUnfinished(email, since) {
      const account = accounts.byEmail(email)
      if (account && !account.confirmed && account.createdAt >= since.getTime()) {
        accounts.remove(account)
      }
    },

    async resendConfirmationLink(email, now) {
      const account = accounts.byEmail(email)
      if (!account || account.confirmed) return 'none'
      const take = takeResend(account.resends, now)
      if (!take.allowed) return 'capped'
      account.resends = take.next
      // Whoever opens the new link chooses the password: the first sign-up's may not be theirs
      mailConfirmation(account, true)
      return 'sent'
    },

    async findPendingConfirmation(token) {
      const account = accounts.holding(token)
      return account?.confirmation
        ? { account: account.id, setsPassword: account.confirmation.setsPassword }
        : null
    },

    wasConfirmedWith: async (token) =>
      accounts.all().some(({ confirmedWith }) => confirmedWith === token),

    async setPasswordBeforeConfirming(token, newPassword) {
      const account = accounts.holding(token)
      if (!account?.confirmation?.setsPassword) return 'invalid-link'
      account.password = newPassword
      account.confirmation.setsPassword = false
      return 'set'
    },

    async confirm(token) {
      const account = accounts.holding(token)
      if (!account) return 'invalid-link'
      Object.assign(account, { confirmed: true, confirmation: null })
      return 'confirmed'
    },

    async rememberConfirmedLink(id, token) {
      const account = accounts.withId(id)
      if (account) account.confirmedWith = token
    },

    lastConfirmationLink: (email) => confirmationsMailed.get(toKey(email)) ?? null,
  }
}
