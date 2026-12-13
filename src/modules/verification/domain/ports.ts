import type {
  ConfirmAttemptResult,
  Confirmation,
  ConfirmationsDeleted,
  RequestOutcome,
} from './types'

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

/**
 * What the CMS side may ask of this area (decision 0026 §3.2, the owner's decision of 2026-12-12
 * on #1809): follow a link, ask for a link, say whether an address is confirmed, and delete what
 * retention no longer keeps. A hook, the endpoint or the confirmer service reads its input, calls
 * one of these and answers; `cms.ts` binds them for each request, so every read and write stays in
 * that request's transaction.
 */
export type ConfirmationFlows = {
  /**
   * One Confirm click: within the tries limit for `clientIp`, and with a passing robot check
   * (`humanToken`) while the check is on, follows the link whose token `readToken` gives. The limit
   * is checked first, then the robot check, and only then is `readToken` called, so a refused click
   * never reads the request's body.
   */
  confirmFromLink(attempt: {
    readToken: () => Promise<unknown>
    clientIp: string | null
    humanToken: string | null
  }): Promise<ConfirmAttemptResult>
  /** Sends a confirmation link to `address`, within the limits, and says what happened. */
  request(address: unknown, from: { clientIp: string | null }): Promise<RequestOutcome>
  /** Whether `address` was confirmed. False for anything that isn't one address. */
  isConfirmed(address: unknown): Promise<boolean>
  /** Applies the retention rules now: deletes what nothing keeps, and says how many went. */
  deleteExpired(): Promise<ConfirmationsDeleted>
}
