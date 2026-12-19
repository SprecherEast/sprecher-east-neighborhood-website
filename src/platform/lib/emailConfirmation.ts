/*
 * The "email confirmed" contract (decision 0026 §1.5, decision 0008, #1903): how other business
 * areas reach Email verification without importing it, in the site's own words. Email verification
 * provides the confirmer and runs the listeners and keepers; Contact forms uses the confirmer and
 * hands in a listener and a keeper; Accounts hands in a keeper. `src/payload.config.ts` binds each
 * side for one request (its transaction, headers and log), the way it binds the Email sender port,
 * so none of these names a request or a framework. Pure.
 */

/**
 * Confirming that an email address belongs to the person who typed it (#183). It never joins the
 * caller's transaction, so a failure in it can't roll back the caller's work. Neither method
 * throws, for a limit, a bad address or a failure: the caller answers the person the same way
 * whatever happened, and nobody learns whether an address is known or confirmed.
 */
export interface EmailConfirmer {
  /** Whether this address was confirmed before. False for anything that isn't one address. */
  isConfirmed(address: string): Promise<boolean>
  /** Sends a confirmation link to the address, within the limits; does nothing once confirmed. */
  request(address: string): Promise<void>
}

/**
 * Runs once when an address is confirmed, inside the confirming request's transaction: an area
 * that asked for the confirmation marks its own records (a contact message becomes confirmed, for
 * example). The address is normalized (trimmed, lowercase).
 */
export type EmailConfirmedListener = (address: string) => Promise<void>

/**
 * Asked before a confirmed address is deleted for retention (#274): of these addresses, which
 * does an area still need (a message that is still kept, an account)? Those stay. Asked inside
 * the retention task's own request. The addresses are normalized.
 */
export type ConfirmedEmailKeeper = (addresses: readonly string[]) => Promise<ReadonlySet<string>>
