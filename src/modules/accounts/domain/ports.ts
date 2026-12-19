import type { EmailSender } from '@/platform/lib'

import type { SignInValues } from './credentials'
import type { AccountId } from './ids'
import type { PasskeyCeremony, PasskeyChallenges, PasskeyStore } from './passkeyPorts'
import type { RelyingParty } from './passkeys'
import type { SignInStanding, SocialProvider } from './socialSignIn'
import type { SignUpStore } from './signUpPorts'
import type { CurrentUser } from './types'

/*
 * The Accounts storage port (decision 0026 §3.2, #1838, #1884, #1886, #1888, #1890, #1891,
 * #1893, #1895): what the password, sign-up and confirmation flows, the sessions, adding, listing,
 * removing and signing in with passkeys, and the Google card ask of a store of accounts, in their
 * own words, and only that. Sign-up and
 * confirming are in `signUpPorts.ts`, the passkeys, their challenges and the ceremony in
 * `passkeyPorts.ts`. Payload's auth stays the engine behind it (0026 §5): it hashes the passwords,
 * keeps the sessions, locks an account after wrong passwords and makes the reset and confirmation
 * links; the Payload adapter reaches it and rebuilds none of it. The contract tests
 * (`testing/accountStoreContract.ts`) hold every store to these promises:
 *
 * - The account is the session's own, or the link's, never one a caller names. A password change
 *   reads it from the session of the browser that asks. Sign-up names an address, and the store
 *   decides everything about the account but its name, address and password. A confirmation link
 *   names its account by its token, the proof only the mailbox holds, so every confirmation member
 *   that changes an account is keyed by the token, and the store finds the account itself. The one
 *   member that takes an account is `rememberConfirmedLink`, because the store clears the token
 *   when it confirms: the use case hands back the account `findPendingConfirmation` answered for
 *   that token, and the member only keeps a record of the link. The account never reaches the
 *   visitor. The passkey store's members take an account too: the one the use case read from the
 *   session (`signInSession()`), never one a form sends. Signing in with a passkey reads the
 *   owner's standing and starts its session (`signInStanding`, `startFor`) for the account that
 *   holds the passkey the ceremony verified, the store's own answer, never one a caller names. The
 *   provider links take the account the use case read from the session, never one a form sends.
 * - No answer a visitor gets tells whether an address has an account. Sending a reset link answers
 *   the same for every address, and a sign-in has one refusal, whichever check failed. Sign-up's
 *   `address-taken` stays with the use case, which answers it like `created`. The answers are the
 *   same but their timing is not: a new address answers more slowly than a taken one, since the
 *   store hashes its password and mails its link before it answers (tracked in #290).
 * - Every answer is an outcome in these words, never the store's error. A store throws only when it
 *   fails on its own side: a use case answers that as a server error, the one failure it logs, and
 *   forgot password, which sends after its answer has gone out, logs it from the background task.
 *   Sign-up logs it too, removes the unfinished account and still answers as for any address.
 *
 * "This browser" is the one the request comes from: the store keeps its sign-in, and a sign-in in
 * one browser is not one in another.
 */

/** How a password sign-in ended. `refused` never says which check failed. */
export type PasswordSignInOutcome = 'signed-in' | 'refused'

/**
 * How setting a password from a reset link ended: `invalid-link` for a link that is unknown, used
 * or past its lifetime; `rejected` when the store won't take the new password.
 */
export type PasswordResetOutcome = 'set' | 'invalid-link' | 'rejected'

/**
 * How changing this browser's account's password ended: nobody is signed in here (`signed-out`),
 * the current password was refused (`wrong-password`, also for a locked account), or the store
 * won't take the new one (`rejected`).
 */
export type PasswordChangeOutcome = 'changed' | 'signed-out' | 'wrong-password' | 'rejected'

export type AccountStore = {
  /**
   * Mails a reset link to the account that uses `email`, if one does and its address is confirmed;
   * otherwise it does nothing, and answers the same.
   */
  sendResetLink(email: string): Promise<void>

  /**
   * Sets `newPassword` on the account a reset link was mailed to, from the link's `token`. A link
   * works once, for its lifetime (`RESET_LINK_LIFETIME_MS`). Setting the password unlocks the
   * account and ends every session it has, and signs no browser in: the person signs in next.
   */
  setPasswordFromLink(link: { token: string; newPassword: string }): Promise<PasswordResetOutcome>

  /**
   * Signs this browser in to the account that uses `email` (in any case), when `password` is its
   * own and the account may sign in: it is confirmed and not locked. Wrong passwords count towards
   * locking it. A sign-in lasts two hours, or a week with `rememberMe` ("Keep me signed in").
   */
  signIn(credentials: SignInValues): Promise<PasswordSignInOutcome>

  /**
   * Sets `newPassword` on the account signed in in this browser, once `currentPassword` is its own.
   * Its other sessions end; this browser stays signed in.
   */
  changeOwnPassword(change: {
    currentPassword: string
    newPassword: string
  }): Promise<PasswordChangeOutcome>

  /**
   * What signing in by a way that isn't a password needs to know about an account (#1893): its
   * role, whether its address is verified, and until when it is locked; `null` for an account
   * the store doesn't hold. It only reads, and the use case never shows it to the visitor.
   */
  signInStanding(account: AccountId): Promise<SignInStanding | null>
}

/**
 * The account signed in in this browser, its address, and when this sign-in began: the start of
 * the session itself, so staying signed in never makes an old sign-in look new. `null` when the
 * time can't be read, which counts as not recent (`isRecentSignIn`).
 */
export type SignInSession = { accountId: AccountId; email: string; signedInAt: Date | null }

/**
 * Who is signed in in this browser, signing it in to an account and signing it out (#1888,
 * #1893). The account read is the session's own: no reading member takes an account or an
 * address, so nothing a form or a caller sends can name one; `startFor` takes the account a
 * passkey's check proved, never one from input. A session ends when it is signed out, when its
 * time runs out, or when the account's password is reset (`setPasswordFromLink`); from then on
 * `current()` and `signInSession()` answer null, whatever the browser still sends. A sign-in in
 * one browser is not one in another, and neither is a sign-out.
 */
export type Sessions = {
  /** The account signed in in this browser while its session lasts, or null for nobody. */
  current(): Promise<CurrentUser | null>

  /**
   * The same account with when this browser's sign-in began, for a step that needs a recent
   * sign-in (#1890), or null for nobody. Read afresh at each call, never remembered, so the check
   * sees this moment.
   */
  signInSession(): Promise<SignInSession | null>

  /**
   * Signs this browser in to `account` with a new session that starts now, as a password sign-in
   * would once the password matched: for two hours, or a week with `rememberMe` ("Keep me signed
   * in"). It checks nothing about the account: the caller decided it may be signed in to. Throws
   * for an account the store doesn't hold, and signs nobody in.
   */
  startFor(account: AccountId, options: { rememberMe: boolean }): Promise<void>

  /**
   * Signs this browser out: its session ends and the browser forgets it, even when the session is
   * already gone or the store fails to end it (it then throws once the browser is signed out).
   * Signing out a browser where nobody is signed in is fine and changes nothing.
   */
  end(): Promise<void>
}

/**
 * The identities from sign-in providers linked to accounts (#1895), as the Google card on the
 * account page reads and clears them. Each member takes the account the use case read from the
 * session, never one a form or a caller names. Removing carries the account in its own condition,
 * so it never touches another account's link, whatever the caller checked before. An account the
 * store never gave has no link.
 */
export type ProviderLinks = {
  /** Whether the account has an identity from `provider` linked now. */
  isLinked(account: AccountId, provider: SocialProvider): Promise<boolean>

  /**
   * Removes the account's identity from `provider`, only while it has one, in one conditional
   * write, and answers whether it did: an account with none answers `false` and changes nothing,
   * and of two removals at the same moment at most one answers `true`. Other accounts' links stay
   * as they are. The provider's identity is then on no account, so it can be linked again.
   */
  unlink(account: AccountId, provider: SocialProvider): Promise<boolean>
}

/**
 * What a storage adapter offers the composition root (decision 0026, rule L12): its store of
 * accounts, its sign-ups, its sessions, its passkeys with their challenges and ceremony, the
 * relying party passkeys use (`null` while they are off), the accounts' provider links (#1895), how
 * it mails an account's own address (the kernel's Email sender port, #1808), and where the store's
 * own admin screens open, which the header links staff to (#378). `data/adapter.ts` exports
 * exactly one value of this type, and nothing else.
 */
export type AccountsAdapter = {
  accounts: AccountStore
  signUps: SignUpStore
  sessions: Sessions
  passkeys: PasskeyStore
  challenges: PasskeyChallenges
  ceremony: PasskeyCeremony
  relyingParty(): RelyingParty | null
  providerLinks: ProviderLinks
  emails: EmailSender
  adminPath: string
}
