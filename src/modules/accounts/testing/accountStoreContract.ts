import { afterEach, beforeAll, describe, vi } from 'vitest'

import type { Role } from '@/platform/lib'

import type { AccountId, PasskeyId } from '../domain/ids'
import type { PasskeyChallenges, PasskeyStore } from '../domain/passkeyPorts'
import type {
  AccountHousekeeping,
  AccountStore,
  PendingLinks,
  ProviderLinks,
  Sessions,
  SignInFlows,
} from '../domain/ports'
import type { SocialProvider } from '../domain/socialSignIn'
import type { SignUpStore } from '../domain/signUpPorts'
import { describeAccountAddress } from './contract/accountAddress'
import { describeAccountSignIn } from './contract/accountSignIn'
import { describeBrowserProviderCopy } from './contract/browserProviderCopy'
import { describeChallenges } from './contract/challenges'
import { describeConfirmation } from './contract/confirmation'
import { describeHousekeeping } from './contract/housekeeping'
import { describePasskeys } from './contract/passkeys'
import { describePasskeyUse } from './contract/passkeyUse'
import { describePasswordChange } from './contract/passwordChange'
import { describePasswordCheck } from './contract/passwordCheck'
import { describePendingLinks } from './contract/pendingLinks'
import { describeProviderAccounts } from './contract/providerAccounts'
import { describeProviderLinks } from './contract/providerLinks'
import { describeResetLinks } from './contract/resetLinks'
import { describeSessions } from './contract/sessions'
import { describeSignIn } from './contract/signIn'
import { describeSignInFlows } from './contract/signInFlows'
import { describeSignUp } from './contract/signUp'
import { describeUnknownIds } from './contract/unknownIds'

/*
 * The Accounts storage port's contract (decision 0026 §3.2, #1838, #1884, #1886, #1888, #1890,
 * #1891, #1893, #1895, #1896, #1898, #1901, #1902, #1908):
 * one suite, run against every store of accounts, so the in-memory fake the use-case tests rely on
 * behaves as the real store does on what the port promises: the account is the session's own or
 * the link's, no answer a visitor gets tells whether an address has an account, and a refusal
 * never says which check failed. No case names the store it runs on; the cases are in
 * `contract/signIn.ts`, `contract/resetLinks.ts`, `contract/passwordChange.ts`,
 * `contract/signUp.ts`, `contract/confirmation.ts`, `contract/sessions.ts`,
 * `contract/accountSignIn.ts`, `contract/accountAddress.ts`, `contract/passkeys.ts`,
 * `contract/passkeyUse.ts`, `contract/challenges.ts`, `contract/providerLinks.ts`,
 * `contract/passwordCheck.ts`, `contract/pendingLinks.ts`, `contract/providerAccounts.ts`,
 * `contract/signInFlows.ts`, `contract/browserProviderCopy.ts`, `contract/housekeeping.ts` and
 * `contract/unknownIds.ts`.
 * Runners:
 * `testing/inMemoryAccountStore.test.ts` (the fake) and `data/accountStore.payload.test.ts` (the
 * real store).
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
  /** The passkey challenges, tied to the browser the store answers. */
  challenges: PasskeyChallenges
  /**
   * Gives `account` a passkey with this label, added now, as the store's own save does; gives its
   * id, which a save doesn't answer, so a case can name the passkey it seeded.
   */
  addPasskey(account: AccountId, label: string): Promise<PasskeyId>
  /** The accounts' links to sign-in providers' identities. */
  providerLinks: ProviderLinks
  /**
   * Links `subject` from `provider` to `account`, as connecting it does; throws when the store
   * didn't, so a case starts from the link it means.
   */
  linkProvider(account: AccountId, provider: SocialProvider, subject: string): Promise<void>
  /** Google's answers parked for the password step, tied to the browser the store answers. */
  pendingLinks: PendingLinks
  /** The sign-ins started with a provider, tied to the browser the store answers. */
  signInFlows: SignInFlows
  /** The checks and clean-up of the CMS hooks and retention tasks, as `cms.ts` binds them. */
  housekeeping: AccountHousekeeping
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
  /**
   * The id the store gave the seeded account that uses `email`: read from the store, so the
   * contract never makes an account id itself.
   */
  idOf(email: string): AccountId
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
    describeAccountSignIn(() => harness)
    describeAccountAddress(() => harness)
    describePasskeys(() => harness)
    describePasskeyUse(() => harness)
    describeChallenges(() => harness)
    describeProviderLinks(() => harness)
    describePasswordCheck(() => harness)
    describePendingLinks(() => harness)
    describeProviderAccounts(() => harness)
    describeSignInFlows(() => harness)
    describeBrowserProviderCopy(() => harness)
    describeHousekeeping(() => harness)
    describeUnknownIds(() => harness)
  })
}
