import { afterEach, beforeAll, describe, vi } from 'vitest'

import type { Role } from '@/platform/lib'

import type { AccountId, PasskeyId } from '../domain/ids'
import type { AccountStore, PasskeyStore, Sessions, SignUpStore } from '../domain/ports'
import { describeConfirmation } from './contract/confirmation'
import { describePasskeys } from './contract/passkeys'
import { describePasswordChange } from './contract/passwordChange'
import { describeResetLinks } from './contract/resetLinks'
import { describeSessions } from './contract/sessions'
import { describeSignIn } from './contract/signIn'
import { describeSignUp } from './contract/signUp'

/*
 * The Accounts storage port's contract (decision 0026 §3.2, #1838, #1884, #1886, #1888, #1890):
 * one suite, run against every store of accounts, so the in-memory fake the use-case tests rely on
 * behaves as the real store does on what the port promises: the account is the session's own or
 * the link's, no answer a visitor gets tells whether an address has an account, and a refusal
 * never says which check failed. No case names the store it runs on; the cases are in
 * `contract/signIn.ts`, `contract/resetLinks.ts`, `contract/passwordChange.ts`,
 * `contract/signUp.ts`, `contract/confirmation.ts`, `contract/sessions.ts` and
 * `contract/passkeys.ts`. Runners: `testing/inMemoryAccountStore.test.ts` (the fake) and
 * `data/accountStore.payload.test.ts` (the real store).
 */

/**
 * An account to store. `confirmed: false` is one whose address was never confirmed; it has no name
 * unless `name` gives one, and is a guest unless `role` says otherwise.
 */
export type SeedAccount = {
  email: string
  password: string
  confirmed?: boolean
  name?: string
  role?: Role
}

export type Seeded = {
  store: AccountStore
  signUps: SignUpStore
  sessions: Sessions
  passkeys: PasskeyStore
  /**
   * Gives `account` a passkey with this label, added now, as a store's own add would; gives its id.
   * Adding is a later step's member of the port, so the contract seeds passkeys this way.
   */
  addPasskey(account: AccountId, label: string): Promise<PasskeyId>
  /** The token of the last reset link the store mailed to `email`, or `null` when it mailed none. */
  lastResetLink(email: string): string | null
  /**
   * The token of the last confirmation link the store mailed to `email`, or `null` when it mailed
   * none.
   */
  lastConfirmationLink(email: string): string | null
  /**
   * From now on the store answers requests from browser `name`, which keeps its own sign-in (none
   * at first). The store starts in browser `first`.
   */
  useBrowser(name: string): void
}

/**
 * A store under test: `seed` replaces every account it holds with these, signed in nowhere and
 * with no passkeys, and forgets every browser.
 */
export type AccountStoreHarness = {
  seed(accounts: SeedAccount[]): Promise<Seeded>
}

/** Runs the contract against the store `setup` gives. */
export function describeAccountStoreContract(
  name: string,
  setup: () => Promise<AccountStoreHarness>,
) {
  describe(`the Accounts storage port: ${name}`, () => {
    let harness: AccountStoreHarness

    beforeAll(async () => {
      harness = await setup()
    }, 60_000)

    afterEach(() => {
      vi.useRealTimers()
    })

    describeSignIn(() => harness)
    describeResetLinks(() => harness)
    describePasswordChange(() => harness)
    describeSignUp(() => harness)
    describeConfirmation(() => harness)
    describeSessions(() => harness)
    describePasskeys(() => harness)
  })
}
