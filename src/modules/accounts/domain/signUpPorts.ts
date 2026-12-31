import type { AccountId } from './ids'

/*
 * Signing up (#1884) and confirming the account from its link (#1886): the sign-up part of the
 * Accounts storage port (`ports.ts`, decision 0026 §3.2), under the same promises, which the
 * contract's cases in `testing/contract/signUp.ts` and `testing/contract/confirmation.ts` hold
 * every store to.
 */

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
