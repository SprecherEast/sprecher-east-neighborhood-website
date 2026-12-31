import type { AccountId } from '../domain/ids'
import type { PasskeyChallenges } from '../domain/passkeyPorts'
import type {
  AccountHousekeeping,
  AccountStore,
  PendingLinks,
  ProviderLinks,
  Sessions,
  SignInFlows,
} from '../domain/ports'
import { RESET_LINK_LIFETIME_MS } from '../domain/linkLifetimes'
import { REMEMBER_ME_LIFETIME_MS } from '../domain/sessionLifetimes'
import { toAccountName, type SignInStanding } from '../domain/socialSignIn'
import type { SeedAccount } from './accountStoreContract'
import { browserProviderCopies } from './browserProviderCopies'
import { type Held, heldAccounts, toKey } from './heldAccounts'
import { inMemoryHousekeeping } from './inMemoryHousekeeping'
import { inMemoryPasskeyChallenges } from './inMemoryPasskeyChallenges'
import { inMemoryPasskeyStore, type InMemoryPasskeyStore } from './inMemoryPasskeyStore'
import { inMemoryPendingLinks } from './inMemoryPendingLinks'
import { inMemoryProviderLinks } from './inMemoryProviderLinks'
import { inMemorySignInFlows } from './inMemorySignInFlows'
import { inMemorySignUpStore, type InMemorySignUpStore } from './inMemorySignUpStore'

/*
 * An in-memory store of accounts for the use-case tests, held to the Accounts storage port's
 * contract (`accountStoreContract.ts`) like the Payload adapter, so it behaves as Payload's auth
 * does on what the contract checks: addresses in any case, one refusal, the lockout, reset links
 * that work once for their lifetime, sessions per browser that a sign-out, a reset or their time
 * ends, each knowing when it began, a session started for an account a passkey proved, an account's
 * standing for that sign-in, sign-ups (`inMemorySignUpStore.ts`), the accounts' passkeys
 * (`inMemoryPasskeyStore.ts`) with the challenges each browser holds
 * (`inMemoryPasskeyChallenges.ts`), their provider links (`inMemoryProviderLinks.ts`), the accounts
 * a provider's identity makes, each account's own address, Google's answers parked for the password
 * step (`inMemoryPendingLinks.ts`) and the sign-ins each browser started
 * (`inMemorySignInFlows.ts`), which share each browser's one copy (`browserProviderCopies.ts`),
 * and the CMS's checks and clean-up on all of them (`inMemoryHousekeeping.ts`). The accounts
 * themselves are in `heldAccounts.ts`.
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
  /** The accounts' provider links, the adapter's `providerLinks`. */
  providerLinks: ProviderLinks
  /** Google's answers parked for each browser, the adapter's `pendingLinks`. */
  pendingLinks: PendingLinks
  /** The sign-ins each browser started, the adapter's `signInFlows`. */
  signInFlows: SignInFlows
  /** The CMS hooks' and retention tasks' checks and clean-up, the adapter's `housekeepingFor`. */
  housekeeping: AccountHousekeeping
  /** The token of the last reset link mailed to `email`, or `null` when none was. */
  lastResetLink(email: string): string | null
  /** Answers requests from browser `name` from now on; it starts in browser `first`. */
  useBrowser(name: string): void
  /** The id the store gave the account that uses `email`, for a test to start from. */
  idOf(email: string): AccountId
}

/** Wrong passwords that lock an account, and for how long: Payload's defaults, which the site keeps. */
const LOCK_AFTER = 5
const LOCK_FOR_MS = 10 * 60_000

/** How long a sign-in lasts without "Keep me signed in": Payload's default, which the site keeps. */
const SIGN_IN_FOR_MS = 2 * 60 * 60_000

/** What the sign-in rule reads about an account: its role, confirmation and lock. */
const standingOf = (held: Held): SignInStanding => ({
  role: held.role,
  verified: held.confirmed,
  lockedUntil: held.lockedUntil > 0 ? new Date(held.lockedUntil) : null,
})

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
    const held = account?.sessions.get(signedIn.session)
    return account && held && held.until > Date.now()
      ? { account, session: signedIn.session }
      : null
  }

  /** Signs this browser in to `account` with a new session, for two hours or a week. */
  function begin(account: Held, rememberMe: boolean): void {
    const session = accounts.next('session')
    const since = new Date()
    const until = since.getTime() + (rememberMe ? REMEMBER_ME_LIFETIME_MS : SIGN_IN_FOR_MS)
    account.sessions.set(session, { since, until })
    browsers.set(browser, { email: account.email, session })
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
      const signedInAt = account.sessions.get(session)?.since ?? null
      return { accountId: account.id, email: account.email, signedInAt }
    },

    async startFor(account, { rememberMe }) {
      const held = accounts.withId(account)
      if (!held) throw new Error('The account to sign in to is gone')
      begin(held, rememberMe)
    },

    async end() {
      const signedIn = sessionAccount()
      signedIn?.account.sessions.delete(signedIn.session)
      browsers.delete(browser)
    },
  }

  const providerLinks = inMemoryProviderLinks((account) => accounts.withId(account) !== undefined)
  // A started sign-in and a parked answer share each browser's one copy, as they share a cookie
  const providerCopies = browserProviderCopies()

  const passkeys = inMemoryPasskeyStore()
  const challenges = inMemoryPasskeyChallenges(() => browser)
  const pendingLinks = inMemoryPendingLinks(() => browser, providerCopies)

  return {
    signUps: inMemorySignUpStore(accounts),
    sessions,
    passkeys,
    challenges,
    providerLinks,
    pendingLinks,
    signInFlows: inMemorySignInFlows(() => browser, providerCopies),
    housekeeping: inMemoryHousekeeping({ accounts, passkeys, challenges, pendingLinks }),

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

    async signIn({ email, password, rememberMe }) {
      const account = accounts.byEmail(email)
      if (!checkPassword(account, password)) return 'refused'
      begin(account, rememberMe)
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

    async signInStanding(account) {
      const held = accounts.withId(account)
      return held ? standingOf(held) : null
    },

    async findByEmail(email) {
      const held = accounts.byEmail(email)
      return held ? { account: held.id, standing: standingOf(held) } : null
    },

    isPasswordFor: async (email, password) => checkPassword(accounts.byEmail(email), password),

    async createConfirmedFromProvider({ provider, subject, email, name }) {
      // As Payload's create: an address or an identity another account holds is refused whole
      const holder = await providerLinks.accountLinkedTo(provider, subject)
      if (accounts.byEmail(email) || holder !== null) {
        throw new Error('An account already uses the address or holds the identity')
      }
      const password = crypto.randomUUID()
      const held = accounts.hold({ email, password, name: toAccountName(name) ?? undefined })
      await providerLinks.link(held.id, provider, subject)
      return held.id
    },

    emailOf: async (account) => accounts.withId(account)?.email ?? null,

    lastResetLink: (email) => mailed.get(toKey(email)) ?? null,
    useBrowser(name) {
      browser = name
    },
    idOf(email) {
      const held = accounts.byEmail(email)
      if (!held) throw new Error(`No account uses ${email}`)
      return held.id
    },
  }
}
