import { afterEach, beforeAll, describe, vi } from 'vitest'

import type { AccountStore, SignUpStore } from '../domain/ports'
import { describeConfirmation } from './contract/confirmation'
import { describePasswordChange } from './contract/passwordChange'
import { describeResetLinks } from './contract/resetLinks'
import { describeSignIn } from './contract/signIn'
import { describeSignUp } from './contract/signUp'

/*
 * The Accounts storage port's contract (decision 0026 §3.2, #1838, #1884, #1886): one suite, run
 * against every store of accounts, so the in-memory fake the use-case tests rely on behaves as the
 * real store does on what the port promises: the account is the session's own or the link's, no
 * answer a visitor gets tells whether an address has an account, and a refusal never says which
 * check failed. No case names the store it runs on; the cases are in `contract/signIn.ts`,
 * `contract/resetLinks.ts`, `contract/passwordChange.ts`, `contract/signUp.ts` and
 * `contract/confirmation.ts`. Runners: `testing/inMemoryAccountStore.test.ts` (the fake) and
 * `data/accountStore.payload.test.ts` (the real store).
 */

/** An account to store. `confirmed: false` is one whose address was never confirmed. */
export type SeedAccount = { email: string; password: string; confirmed?: boolean }

export type Seeded = {
  store: AccountStore
  signUps: SignUpStore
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
 * A store under test: `seed` replaces every account it holds with these, signed in nowhere, and
 * forgets every browser.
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
  })
}
