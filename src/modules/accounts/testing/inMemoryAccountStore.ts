import type { PasskeyChallenges } from '../domain/passkeyPorts'
import type { AccountStore, Sessions } from '../domain/ports'
import { RESET_LINK_LIFETIME_MS } from '../domain/linkLifetimes'
import type { SeedAccount } from './accountStoreContract'
import { type Held, heldAccounts, toKey } from './heldAccounts'
import { inMemoryPasskeyChallenges } from './inMemoryPasskeyChallenges'
import { inMemoryPasskeyStore, type InMemoryPasskeyStore } from './inMemoryPasskeyStore'
import { inMemorySignUpStore, type InMemorySignUpStore } from './inMemorySignUpStore'

/*
 * An in-memory store of accounts for the use-case tests, held to the Accounts storage port's
 * contract (`accountStoreContract.ts`) like the Payload adapter, so it behaves as Payload's auth
 * does on what the contract checks: addresses in any case, one refusal, the lockout, reset links
 * that work once for their lifetime, sessions per browser that a sign-out or a reset ends, each
 * knowing when it began, sign-ups (`inMemorySignUpStore.ts`), and the accounts' passkeys
 * (`inMemoryPasskeyStore.ts`) with the challenges each browser holds
 * (`inMemoryPasskeyChallenges.ts`). The accounts themselves are in `heldAccounts.ts`.
 */

/**
 * An account to hold, as the contract seeds one: `confirmed: false` is one whose address was never
 * confirmed; no `name` is none, and no `role` a guest.
 */
export type FakeAccount = SeedAccount

export type InMemoryAccountStore = AccountStore & {
  /** The same accounts' sign-ups, the adapter's `signUps`. */
  signUps: InMemorySignUpStore
  /** Who is signed in in the browser the store answers, the adapter's `sessions`. */
  sessions: Sessions
  /** The accounts' passkeys, the adapter's `passkeys`. */
  passkeys: InMemoryPasskeyStore
  /** The passkey challenges each browser holds, the adapter's `challenges`. */
  challenges: PasskeyChallenges
  /** The token of the last reset link mailed to `email`, or `null` when none was. */
  lastResetLink(email: string): string | null
  /** Answers requests from browser `name` from now on; it starts in browser `first`. */
  useBrowser(name: string): void
}

/** Wrong passwords that lock an account, and for how long: Payload's defaults, which the site keeps. */
const LOCK_AFTER = 5
const LOCK_FOR_MS = 10 * 60_000

/** A store holding the `seed` accounts, signed in nowhere. */
export function inMemoryAccountStore(seed: FakeAccount[]): InMemoryAccountStore {
  const accounts = heldAccounts(seed)
  const mailed = new Map<string, string>()
  const browsers = new Map<string, { email: string; session: string }>()
  let browser = 'first'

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
    const account = accounts.byEmail(signedIn.email)
    return account?.sessions.has(signedIn.session) ? { account, session: signedIn.session } : null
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
    signUps: inMemorySignUpStore(accounts),
    sessions,
    passkeys: inMemoryPasskeyStore(),
    challenges: inMemoryPasskeyChallenges(() => browser),

    async sendResetLink(email) {
      const account = accounts.byEmail(email)
      if (!account) return
      account.link = { token: accounts.next('link'), expires: Date.now() + RESET_LINK_LIFETIME_MS }
      // The link is made, but an unconfirmed address is mailed nothing
      if (account.confirmed) mailed.set(account.email, account.link.token)
    },

    async setPasswordFromLink({ token, newPassword }) {
      const account = accounts
        .all()
        .find(({ link }) => link?.token === token && link.expires > Date.now())
      if (!account) return 'invalid-link'
      if (!newPassword) return 'rejected'
      Object.assign(account, { password: newPassword, link: null, failedTries: 0, lockedUntil: 0 })
      account.sessions.clear()
      return 'set'
    },

    async signIn({ email, password }) {
      const account = accounts.byEmail(email)
      if (!checkPassword(account, password)) return 'refused'
      const session = accounts.next('session')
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
