import type { SignInValues } from './credentials'

/*
 * The Accounts storage port (decision 0026 §3.2, #1838): what the password flows ask of a store of
 * accounts, in their own words, and only that. Payload's auth stays the engine behind it (0026 §5):
 * it hashes the passwords, keeps the sessions, locks an account after wrong passwords and makes the
 * reset links; the Payload adapter reaches it and rebuilds none of it. The contract tests
 * (`testing/accountStoreContract.ts`) hold every store to these promises:
 *
 * - The account is the session's own. No method names an account to act on: a password change reads
 *   it from the session of the browser that asks, never from the caller.
 * - No answer tells whether an address has an account. Sending a reset link answers the same for
 *   every address, and a sign-in has one refusal, whichever check failed.
 * - Every answer is an outcome in these words, never the store's error. A store throws only when it
 *   fails on its own side: a use case answers that as a server error, the one failure it logs, and
 *   forgot password, which sends after its answer has gone out, logs it from the background task.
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

/**
 * What a storage adapter offers the composition root (decision 0026, rule L12): its store of
 * accounts. `data/adapter.ts` exports exactly one value of this type, and nothing else.
 */
export type AccountsAdapter = { accounts: AccountStore }
