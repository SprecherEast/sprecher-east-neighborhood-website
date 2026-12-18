import type { SignInValues } from './credentials'

/*
 * The Accounts storage port (decision 0026 §3.2, #1838, #1884): what the password and sign-up
 * flows ask of a store of accounts, in their own words, and only that. Payload's auth stays the
 * engine behind it (0026 §5): it hashes the passwords, keeps the sessions, locks an account after
 * wrong passwords and makes the reset and confirmation links; the Payload adapter reaches it and
 * rebuilds none of it. The contract tests (`testing/accountStoreContract.ts`) hold every store to
 * these promises:
 *
 * - The account is the session's own. No method names an account to act on: a password change reads
 *   it from the session of the browser that asks, never from the caller. Sign-up names an address,
 *   and the store decides everything about the account but its name, address and password.
 * - No answer a visitor gets tells whether an address has an account. Sending a reset link answers
 *   the same for every address, and a sign-in has one refusal, whichever check failed. Sign-up's
 *   `address-taken` stays with the use case, which answers it like `created`.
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
 * Signing up (#1884): what the sign-up flow asks of the store of accounts. The account's role and
 * state are the store's to set, never the caller's: a new account is always a guest whose address
 * is unconfirmed, so it can't sign in until its confirmation link is opened. Neither answer reaches
 * the visitor: the use case answers the same either way, so none tells whether an address has an
 * account. Addresses arrive as the sign-up form parses them, trimmed and in lower case.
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
}

/**
 * What a storage adapter offers the composition root (decision 0026, rule L12): its store of
 * accounts and its sign-ups. `data/adapter.ts` exports exactly one value of this type, and nothing
 * else.
 */
export type AccountsAdapter = { accounts: AccountStore; signUps: SignUpStore }
