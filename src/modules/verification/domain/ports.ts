import type { Confirmation } from './types'

/*
 * The Email verification storage port (decision 0026 §3.2, #1885): what the use cases ask of a store
 * of email confirmations, in their own words. The contract tests
 * (`testing/confirmationStoreContract.ts`) hold every store to it.
 *
 * What the port promises, for every step of the area's move onto it:
 * - Only the newest link for an address works. A link confirms once, within its lifetime.
 * - A store never keeps a working link, only what a link can be checked against. It hands the link's
 *   token back once, when it issues it.
 * - Confirming is one conditional write: of two clicks at once, exactly one is told it confirmed.
 * - A retention delete re-checks its condition as the rows go, so a fresh link or confirmation in
 *   between survives.
 * - Ids are the kernel's opaque `ItemId`. No Payload word crosses the port (collection name,
 *   `where`, `overrideAccess`, `req`).
 *
 * Only the first method exists so far; the later steps add the rest.
 */
export type ConfirmationStore = {
  /**
   * The record whose newest link has this token, or `null` when no record holds it: a token that
   * was replaced by a newer link, or never issued, finds nothing. Changes nothing.
   */
  findByLinkToken(token: string): Promise<Confirmation | null>
}

/** The Payload adapter, as `server.ts` binds it: one store for now. */
export type VerificationAdapter = { confirmations: ConfirmationStore }
