import { RESET_LINK_LIFETIME_MS } from '../domain/linkLifetimes'
import type { AccountStore } from '../domain/ports'

/*
 * An in-memory store of accounts for the use-case tests, held to the Accounts storage port's
 * contract (`accountStoreContract.ts`) like the Payload adapter, so it behaves as Payload's auth
 * does on what the contract checks: addresses in any case, one refusal, the lockout, reset links
 * that work once for their lifetime, and sessions per browser.
 */

/** An account to hold. `confirmed: false` is one whose address was never confirmed. */
export type FakeAccount = { email: string; password: string; confirmed?: boolean }

export type InMemoryAccountStore = AccountStore & {
  /** The token of the last reset link mailed to `email`, or `null` when none was. */
  lastResetLink(email: string): string | null
  /** Answers requests from browser `name` from now on; it starts in browser `first`. */
  useBrowser(name: string): void
}

/** Wrong passwords that lock an account, and for how long: Payload's defaults, which the site keeps. */
const LOCK_AFTER = 5
const LOCK_FOR_MS = 10 * 60_000

type Held = {
  email: string
  password: string
  confirmed: boolean
  failedTries: number
  lockedUntil: number
  link: { token: string; expires: number } | null
  sessions: Set<string>
}

/** A store holding `accounts`, signed in nowhere. */
export function inMemoryAccountStore(accounts: FakeAccount[]): InMemoryAccountStore {
  const held = new Map<string, Held>()
  for (const { email, password, confirmed = true } of accounts) {
    const key = toKey(email)
    held.set(key, {
      email: key,
      password,
      confirmed,
      failedTries: 0,
      lockedUntil: 0,
      link: null,
      sessions: new Set(),
    })
  }
  const mailed = new Map<string, string>()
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

  return {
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
      account.sessions.add(session)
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
      account.sessions = new Set([session])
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
