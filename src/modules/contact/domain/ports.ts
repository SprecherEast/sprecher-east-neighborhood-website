import type { ItemId } from '@/platform/lib'

import type { ContactFormBlock } from './form'
import type { FormEmailSetting } from './formEmails'
import type { HeldEmail } from './heldEmail'
import type { SubmissionAge } from './retention'
import type { FormFieldShape, SubmittedRow } from './senderEmail'

/**
 * What Contact forms needs from its storage, bound in the entry files (decision 0026 §1.4 and
 * §3.2). `Stored` is the stored page block, the adapter's own shape: the core only ever sees the
 * translated `ContactFormBlock`, or null when the block has no form to show. `Request` is the CMS
 * request a hook runs in, which only the adapter reads.
 */
export type ContactAdapter<Stored, Request> = {
  toFormBlock(block: Stored): ContactFormBlock | null
  /** The store of forms and messages, inside a hook's own request (its transaction). */
  submissionsFor(request: Request): SubmissionStore
  /** What sends a message's own emails, inside a hook's own request. */
  formEmailSenderFor(request: Request): FormEmailSender
}

/** One form's email settings, in the order the form lists them, and its fields. */
export type FormEmailSettings = {
  emails: FormEmailSetting[]
  fields: FormFieldShape[]
}

/** A message still waiting for its sender to confirm their address, with the emails it holds. */
export type WaitingSubmission = { id: ItemId; heldEmails: HeldEmail[] }

/**
 * What Contact forms' use cases need from the forms and messages they keep (decision 0026 §3.2,
 * #1882), in the area's own words. A store treats a form or message id it never gave as naming
 * nothing. The `testing/contactContract.ts` suite holds every store to it.
 */
export type SubmissionStore = {
  /** The email settings and fields of form `form`, or null when there is no such form. */
  formEmailSettings(form: ItemId): Promise<FormEmailSettings | null>
  /**
   * The fields of form `form`, as anyone filling it in may read them, or null when there is no such
   * form.
   */
  formFields(form: ItemId): Promise<FormFieldShape[] | null>
  /** Keeps these emails on message `submission`, as given, until its sender confirms. */
  holdEmails(submission: ItemId, emails: HeldEmail[]): Promise<void>
  /** This sender's messages not yet confirmed, each with the emails it holds (none when cleared). */
  waitingFor(senderEmail: string): Promise<WaitingSubmission[]>
  /** Takes the held emails off message `submission`, so they can't be sent twice. */
  clearHeldEmails(submission: ItemId): Promise<void>
  /** Marks this sender's messages confirmed; other senders' messages stay as they are. */
  markConfirmed(senderEmail: string): Promise<void>
  /**
   * The messages a retention window has passed at `now`, not on hold: unconfirmed ones older than
   * the unconfirmed window, and any older than the confirmed one (`src/platform/lib/retention.ts`).
   * Only what the rules read (`SubmissionAge`), never a message's content.
   */
  oldEnoughToDelete(now: number): Promise<SubmissionAge[]>
  /** The forms that ask for an email. */
  formsAskingForEmail(): Promise<ReadonlySet<ItemId>>
  /** The addresses that sent a message at or after `cutoff` (an ISO date). */
  sendersSince(cutoff: string): Promise<ReadonlySet<string>>
  /**
   * Deletes those of messages `ids` that `oldEnoughToDelete(now)` would still give, checking again
   * as it deletes, so a hold or a confirmation made since the read keeps the message; answers how
   * many went. The count only feeds the task's log: an adapter may count an id whose message was
   * already gone as deleted, so callers never rely on it for anything else.
   */
  deleteStillExpired(ids: readonly ItemId[], now: number): Promise<number>
  /** Those of these addresses that still have a stored message. */
  sendersWithMessages(emails: readonly string[]): Promise<ReadonlySet<string>>
}

/**
 * Sends one of a message's own emails with its from, reply-to, cc and bcc, which the shared email
 * sender (`EmailSender`) can't carry. A send that fails rejects; the caller decides what that means.
 */
export type FormEmailSender = {
  send(email: HeldEmail): Promise<void>
}

/** Where a use case reports what went wrong without stopping: the CMS's logger, in tests a spy. */
export type ContactLog = {
  error(message: string): void
}

/**
 * What Contact forms' CMS hooks ask of the core, in the area's own words (decision 0026 §3.2, the
 * owner's decision of 2026-12-12 on #1809): a hook knows only this port, and `cms.ts`, the CMS's
 * composition root, binds it to the use cases and the adapter for each request
 * (`application/contactFlows.ts`).
 */
export type ContactFlows = {
  /** The email settings and fields of form `form`, or null when there is no such form. */
  formEmailSettings(form: ItemId): Promise<FormEmailSettings | null>
  /**
   * The sender's address in a new message to form `form` (null for none): the form's first email
   * field that holds one plain address (#183).
   */
  recordSender(form: ItemId | null, rows: readonly SubmittedRow[]): Promise<string | null>
  /** Keeps a new message's emails on it until its sender confirms their address (#287). */
  holdFormEmails(submission: ItemId, emails: HeldEmail[]): Promise<void>
  /**
   * The sender confirmed their address: sends the emails each of their messages holds, then marks
   * the messages confirmed (#287).
   */
  confirmSender(senderEmail: string): Promise<void>
  /** Applies the owner's retention rules to the stored messages at `now` (#274): how many went. */
  deleteExpiredSubmissions(now: number): Promise<number>
  /**
   * Those of these confirmed addresses that a kept message still needs (#274): Email verification
   * keeps them.
   */
  sendersWithMessages(emails: readonly string[]): Promise<ReadonlySet<string>>
}
