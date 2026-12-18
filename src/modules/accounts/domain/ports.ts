import type { EmailSender } from '@/platform/lib'

import type { SignInValues } from './credentials'
import type { AccountId, PasskeyId } from './ids'
import type { StoredPasskey } from './passkeys'
import type { CurrentUser } from './types'

/*
 * The Accounts storage port (decision 0026 §3.2, #1838, #1884, #1886, #1888, #1890): what the
 * password, sign-up and confirmation flows, the sessions and listing and removing your own
 * passkeys ask of a store of accounts, in their own words, and only that. Payload's auth stays the
 * engine behind it (0026 §5): it hashes the passwords, keeps the sessions, locks an account after
 * wrong passwords and makes the reset and confirmation links; the Payload adapter reaches it and
 * rebuilds none of it. The contract tests (`testing/accountStoreContract.ts`) hold every store to
 * these promises:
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
 *   session (`signInSession()`), never one a form sends.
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
}

/** How making a guest account ended: `address-taken` when an account already uses the address. */
export type SignUpOutcome = 'created' | 'address-taken'

/**
 * What a resend of a confirmation link did: `sent` a new link, nothing because no account that
 * uses the address waits for confirming (`none`), or nothing because its resends reached the cap
 * (`capped`, `VERIFICATION_RESENDS`).
 */
export type ConfirmationResendOutcome = 'sent' | 'none' | 'capped'

/**
 * A confirmation link that still waits to be opened: the account it confirms, and whether whoever
 * opens it must choose the password first, as for a resent link.
 */
export type PendingConfirmation = { account: AccountId; setsPassword: boolean }

/** How opening a confirmation link ended: `invalid-link` for one that is unknown or used. */
export type ConfirmationOutcome = 'confirmed' | 'invalid-link'

/**
 * How setting the password a resent link asks for ended: `invalid-link` when no account waits for
 * this link to set its password (an unknown or used link, a first link, an account that is
 * confirmed or gone) or the store refuses the password, so the link can't be used.
 */
export type ConfirmationPasswordOutcome = 'set' | 'invalid-link'

/**
 * Signing up (#1884) and confirming the account from its link (#1886): what those flows ask of the
 * store of accounts. The account's role and state are the store's to set, never the caller's: a new
 * account is always a guest whose address is unconfirmed, so it can't sign in until its
 * confirmation link is opened. A sign-up's answers never reach the visitor: the use case answers
 * the same either way, so none tells whether an address has an account. Addresses arrive as the
 * sign-up form parses them, trimmed and in lower case. A confirmation link is known by its token
 * alone, and only the person who holds it learns what it did.
 */
export type SignUpStore = {
  /**
   * Makes a guest account with this name, address and password, unconfirmed, and mails it its
   * confirmation link. An address another account uses answers `address-taken` and changes
   * nothing, that account included.
   */
  createGuestAccount(account: {
    name: string
    email: string
    newPassword: string
  }): Promise<SignUpOutcome>

  /**
   * Deletes the unconfirmed account made for `email` at or after `since`, when a sign-up failed
   * after storing it, so the address isn't left taken by an account that can't be confirmed. A
   * confirmed account, or one older than `since`, is never touched.
   */
  removeUnfinished(email: string, since: Date): Promise<void>

  /**
   * Mails a new confirmation link to the unconfirmed account that uses `email`, within its resend
   * cap at `now`. The new link replaces the old one, which stops working, and whoever opens it
   * chooses the password, since the first sign-up's may not be theirs.
   */
  resendConfirmationLink(email: string, now: Date): Promise<ConfirmationResendOutcome>

  /** The account a confirmation link still waits to confirm; `null` for an unknown or used link. */
  findPendingConfirmation(token: string): Promise<PendingConfirmation | null>

  /**
   * Whether this link confirmed its account and was remembered (`rememberConfirmedLink`), so the
   * same link opened again can say so. Answers yes or no, never the account.
   */
  wasConfirmedWith(token: string): Promise<boolean>

  /**
   * Sets the password whoever opened a resent link chose, on the account that link still waits to
   * confirm, and only while the link asks for one: only the mailbox's owner holds the link, so
   * only they choose it. Any other link changes nothing and answers `invalid-link`.
   */
  setPasswordBeforeConfirming(
    token: string,
    newPassword: string,
  ): Promise<ConfirmationPasswordOutcome>

  /** Confirms the account that holds this link. A link works once: then it is `invalid-link`. */
  confirm(token: string): Promise<ConfirmationOutcome>

  /**
   * Remembers that this link confirmed `account`, so `wasConfirmedWith` can answer it later. It
   * takes the account, the one `findPendingConfirmation` answered for the link, because confirming
   * clears the link's token; it writes only that record.
   */
  rememberConfirmedLink(account: AccountId, token: string): Promise<void>
}

/**
 * The account signed in in this browser, its address, and when this sign-in began: the start of
 * the session itself, so staying signed in never makes an old sign-in look new. `null` when the
 * time can't be read, which counts as not recent (`isRecentSignIn`).
 */
export type SignInSession = { accountId: AccountId; email: string; signedInAt: Date | null }

/**
 * Who is signed in in this browser, and signing it out (#1888). The account is the session's own:
 * no member takes an account or an address, so nothing a form or a caller sends can name one. A
 * session ends when it is signed out, when its time runs out, or when the account's password is
 * reset (`setPasswordFromLink`); from then on `current()` and `signInSession()` answer null,
 * whatever the browser still sends. A sign-in in one browser is not one in another, and neither
 * is a sign-out.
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
   * Signs this browser out: its session ends and the browser forgets it, even when the session is
   * already gone or the store fails to end it (it then throws once the browser is signed out).
   * Signing out a browser where nobody is signed in is fine and changes nothing.
   */
  end(): Promise<void>
}

/**
 * An account's saved passkeys, as listing and removing your own ask of them (#1890). Every member
 * that changes or lists passkeys takes the account, which the use case reads from the session and
 * never from a form or a caller; a passkey the store never gave, or one that is gone, names
 * nothing. Removing carries the account in its own condition, so it never removes another
 * account's passkey, whatever the caller checked before.
 */
export type PasskeyStore = {
  /** The account's passkeys, oldest first; none for an account that has none. */
  listFor(account: AccountId): Promise<StoredPasskey[]>

  /** The passkey with this id, on whichever account, or `null` when the store holds none. */
  find(passkey: PasskeyId): Promise<StoredPasskey | null>

  /**
   * Removes the passkey only while it is this account's, and answers whether it did: another
   * account's passkey, an unknown one and one already removed answer `false` and change nothing.
   * Two removals of one passkey at the same moment may both answer `true`.
   */
  removeOwn(account: AccountId, passkey: PasskeyId): Promise<boolean>
}

/**
 * What a storage adapter offers the composition root (decision 0026, rule L12): its store of
 * accounts, its sign-ups, its sessions, its passkeys, how it mails an account's own address (the
 * kernel's Email sender port, #1808), and where the store's own admin screens open, which the
 * header links staff to (#378). `data/adapter.ts` exports exactly one value of this type, and
 * nothing else.
 */
export type AccountsAdapter = {
  accounts: AccountStore
  signUps: SignUpStore
  sessions: Sessions
  passkeys: PasskeyStore
  emails: EmailSender
  adminPath: string
}
