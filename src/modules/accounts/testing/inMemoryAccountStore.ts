import { ROLES, type Role } from '@/platform/lib'

import type { AccountId } from '../domain/ids'
import { RESET_LINK_LIFETIME_MS } from '../domain/linkLifetimes'
import type { AccountStore, Sessions, SignUpStore } from '../domain/ports'
import { type ResendCount, takeResend } from '../domain/verificationResends'
import type { SeedAccount } from './accountStoreContract'
import { testAccountId } from './ids'
import { inMemoryPasskeyStore, type InMemoryPasskeyStore } from './inMemoryPasskeyStore'

/*
 * An in-memory store of accounts for the use-case tests, held to the Accounts storage port's
 * contract (`accountStoreContract.ts`) like the Payload adapter, so it behaves as Payload's auth
 * does on what the contract checks: addresses in any case, one refusal, the lockout, reset links
 * that work once for their lifetime, sessions per browser that a sign-out or a reset ends, each
 * knowing when it began, sign-ups: unconfirmed guests whose confirmation link works once, is
 * replaced by a resend, within the cap, and is remembered once it confirmed its account, and the
 * accounts' passkeys (`inMemoryPasskeyStore.ts`).
 */

/**
 * An account to hold, as the contract seeds one: `confirmed: false` is one whose address was never
 * confirmed; no `name` is none, and no `role` a guest.
 */
export type FakeAccount = SeedAccount

/** The fake's sign-ups, with the confirmation links it mailed, which the contract reads. */
export type InMemorySignUpStore = SignUpStore & {
  /** The token of the last confirmation link mailed to `email`, or `null` when none was. */
  lastConfirmationLink(email: string): string | null
}

export type InMemoryAccountStore = AccountStore & {
  /** The same accounts' sign-ups, the adapter's `signUps`. */
  signUps: InMemorySignUpStore
  /** Who is signed in in the browser the store answers, the adapter's `sessions`. */
  sessions: Sessions
  /** The accounts' passkeys, the adapter's `passkeys`. */
  passkeys: InMemoryPasskeyStore
  /** The token of the last reset link mailed to `email`, or `null` when none was. */
  lastResetLink(email: string): string | null
  /** Answers requests from browser `name` from now on; it starts in browser `first`. */
  useBrowser(name: string): void
}

/** Wrong passwords that lock an account, and for how long: Payload's defaults, which the site keeps. */
const LOCK_AFTER = 5
const LOCK_FOR_MS = 10 * 60_000

type Held = {
  id: AccountId
  email: string
  password: string
  name: string | null
  role: Role
  confirmed: boolean
  failedTries: number
  lockedUntil: number
  link: { token: string; expires: number } | null
  /** Each session the account holds, by its id, and when that sign-in began. */
  sessions: Map<string, Date>
  /** When the account was made, for removing an unfinished sign-up. */
  createdAt: number
  /** The confirmation link it holds, if any. */
  confirmation: { token: string; setsPassword: boolean } | null
  /** The link that confirmed it, once remembered. */
  confirmedWith: string | null
  resends: ResendCount
}

/** A new account as the store holds it, signed in nowhere. */
const toHeld = (
  id: AccountId,
  account: Pick<Held, 'email' | 'password' | 'name' | 'role' | 'confirmed'>,
): Held => ({
  ...account,
  id,
  email: toKey(account.email),
  failedTries: 0,
  lockedUntil: 0,
  link: null,
  sessions: new Map(),
  createdAt: Date.now(),
  confirmation: null,
  confirmedWith: null,
  resends: { resends: 0, since: null },
})

/** A store holding `accounts`, signed in nowhere. */
export function inMemoryAccountStore(accounts: FakeAccount[]): InMemoryAccountStore {
  const held = new Map<string, Held>()
  let made = 0
  const hold = ({ name, role = ROLES.guest, confirmed = true, ...rest }: FakeAccount) => {
    const account = toHeld(testAccountId(++made), { ...rest, name: name ?? null, role, confirmed })
    held.set(account.email, account)
    return account
  }
  for (const account of accounts) hold(account)
  const mailed = new Map<string, string>()
  const confirmationsMailed = new Map<string, string>()
  const browsers = new Map<string, { email: string; session: string }>()
  let browser = 'first'
  let issued = 0
  const next = (what: string) => `${what}-${String(++issued).padStart(16, '0')}`

  /** Payload's password check: a wrong one counts towards the lockout; a locked or unconfirmed account is refused. */
  function checkPassword(account: Held | undefined, password: string): account is Held {
    if (!account || !account.confirmed) return false
    if (account.lockedUntil > Date.now()) return false
    if (account.password !== password) {
      account.failedTries += 1
      if (account.failedTries >= LOCK_AFTER) account.lockedUntil = Date.now() + LOCK_FOR_MS
      return false
    }
    account.failedTries = 0
    return true
  }

  /** The account signed in in this browser, while its session lasts. */
  function sessionAccount(): { account: Held; session: string } | null {
    const signedIn = browsers.get(browser)
    if (!signedIn) return null
    const account = held.get(signedIn.email)
    return account?.sessions.has(signedIn.session) ? { account, session: signedIn.session } : null
  }

  /** Gives the account a new confirmation link and mails it. */
  function mailConfirmation(account: Held, setsPassword: boolean) {
    account.confirmation = { token: next('confirm'), setsPassword }
    confirmationsMailed.set(account.email, account.confirmation.token)
  }

  /** The account holding this confirmation link, if any. */
  const holding = (token: string) =>
    [...held.values()].find(({ confirmation }) => confirmation?.token === token)

  /** The account with this id, if the store still holds it. */
  const withId = (id: AccountId) => [...held.values()].find((account) => account.id === id)

  const signUps: InMemorySignUpStore = {
    async createGuestAccount({ name, email, newPassword }) {
      if (held.has(toKey(email))) return 'address-taken'
      mailConfirmation(hold({ name, email, password: newPassword, confirmed: false }), false)
      return 'created'
    },

    async removeUnfinished(email, since) {
      const account = held.get(toKey(email))
      if (account && !account.confirmed && account.createdAt >= since.getTime()) {
        held.delete(account.email)
      }
    },

    async resendConfirmationLink(email, now) {
      const account = held.get(toKey(email))
      if (!account || account.confirmed) return 'none'
      const take = takeResend(account.resends, now)
      if (!take.allowed) return 'capped'
      account.resends = take.next
      // Whoever opens the new link chooses the password: the first sign-up's may not be theirs
      mailConfirmation(account, true)
      return 'sent'
    },

    async findPendingConfirmation(token) {
      const account = holding(token)
      return account?.confirmation
        ? { account: account.id, setsPassword: account.confirmation.setsPassword }
        : null
    },

    wasConfirmedWith: async (token) =>
      [...held.values()].some(({ confirmedWith }) => confirmedWith === token),

    async setPasswordBeforeConfirming(token, newPassword) {
      const account = holding(token)
      if (!account?.confirmation?.setsPassword) return 'invalid-link'
      account.password = newPassword
      account.confirmation.setsPassword = false
      return 'set'
    },

    async confirm(token) {
      const account = holding(token)
      if (!account) return 'invalid-link'
      Object.assign(account, { confirmed: true, confirmation: null })
      return 'confirmed'
    },

    async rememberConfirmedLink(id, token) {
      const account = withId(id)
      if (account) account.confirmedWith = token
    },

    lastConfirmationLink: (email) => confirmationsMailed.get(toKey(email)) ?? null,
  }

  const sessions: Sessions = {
    async current() {
      const signedIn = sessionAccount()
      if (!signedIn) return null
      const { id, email, name, role } = signedIn.account
      // An empty name is none, as the store's own reads answer it
      return { id, email, name: name || null, role }
    },

    async signInSession() {
      const signedIn = sessionAccount()
      if (!signedIn) return null
      const { account, session } = signedIn
      const signedInAt = account.sessions.get(session) ?? null
      return { accountId: account.id, email: account.email, signedInAt }
    },

    async end() {
      const signedIn = sessionAccount()
      signedIn?.account.sessions.delete(signedIn.session)
      browsers.delete(browser)
    },
  }

  return {
    signUps,
    sessions,
    passkeys: inMemoryPasskeyStore(),

    async sendResetLink(email) {
      const account = held.get(toKey(email))
      if (!account) return
      account.link = { token: next('link'), expires: Date.now() + RESET_LINK_LIFETIME_MS }
      // The link is made, but an unconfirmed address is mailed nothing
      if (account.confirmed) mailed.set(account.email, account.link.token)
    },

    async setPasswordFromLink({ token, newPassword }) {
      const account = [...held.values()].find(
        ({ link }) => link?.token === token && link.expires > Date.now(),
      )
      if (!account) return 'invalid-link'
      if (!newPassword) return 'rejected'
      Object.assign(account, { password: newPassword, link: null, failedTries: 0, lockedUntil: 0 })
      account.sessions.clear()
      return 'set'
    },

    async signIn({ email, password }) {
      const account = held.get(toKey(email))
      if (!checkPassword(account, password)) return 'refused'
      const session = next('session')
      account.sessions.set(session, new Date())
      browsers.set(browser, { email: account.email, session })
      return 'signed-in'
    },

    async changeOwnPassword({ currentPassword, newPassword }) {
      const signedIn = sessionAccount()
      if (!signedIn) return 'signed-out'
      const { account, session } = signedIn
      if (!checkPassword(account, currentPassword)) return 'wrong-password'
      // Never `rejected`: the contract checks no rule of the store's on a changed password
      account.password = newPassword
      for (const other of account.sessions.keys())
        if (other !== session) account.sessions.delete(other)
      return 'changed'
    },

    lastResetLink: (email) => mailed.get(toKey(email)) ?? null,
    useBrowser(name) {
      browser = name
    },
  }
}

/** An address as the store looks it up: trimmed and in lower case, as Payload does. */
const toKey = (email: string) => email.trim().toLowerCase()
