import { type ItemId, toConfirmedCutoff, toUnconfirmedCutoff } from '@/platform/lib'

import { type ContactFlowDeps, contactFlows } from '../application/contactFlows'
import type { HeldEmail } from '../domain/heldEmail'
import type {
  ContactFlows,
  FormEmailSender,
  FormEmailSettings,
  SubmissionStore,
} from '../domain/ports'
import type { SubmissionAge } from '../domain/retention'
import { asksForEmail } from '../domain/senderEmail'

/*
 * Contact forms' storage in memory, for the hook and use-case tests (decision 0026 §3.2, #1881,
 * #1882, #1883). It keeps the contract in `contactContract.ts`, as the Payload adapter does.
 */

/**
 * A message as this store keeps it: `form` is its form's id, `createdAt` (an ISO date) when it was
 * sent, and `retentionHold` staff's hold. A message with no `createdAt` is never old enough to
 * delete, nor counted as sent since any moment.
 */
export type StoredSubmission = {
  id: ItemId
  senderEmail: string | null
  emailConfirmed: boolean | null
  heldEmails: HeldEmail[] | null
  form?: ItemId | null
  createdAt?: string
  retentionHold?: boolean | null
}

/** A copy as a JSON field stores it, so a caller's later change never reaches the store. */
const stored = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T

/** A store of these forms, by id, and these messages; `messages` is what it holds now. */
export function inMemorySubmissions(
  forms: Record<ItemId, Partial<FormEmailSettings>> = {},
  messages: StoredSubmission[] = [],
): SubmissionStore & { messages: StoredSubmission[] } {
  const form = (id: ItemId) => (Object.hasOwn(forms, id) ? forms[id] : undefined)
  const fieldsOf = (found: Partial<FormEmailSettings>) =>
    (found.fields ?? []).map((field) => ({ ...field }))
  const waiting = (senderEmail: string) =>
    messages.filter((m) => m.senderEmail === senderEmail && m.emailConfirmed !== true)
  const before = (message: StoredSubmission, cutoff: string) =>
    message.createdAt !== undefined && Date.parse(message.createdAt) < Date.parse(cutoff)
  /** Not on hold, and past the unconfirmed window unconfirmed, or past the confirmed one. */
  const deletableAt = (now: number) => (message: StoredSubmission) =>
    message.retentionHold !== true &&
    ((message.emailConfirmed !== true && before(message, toUnconfirmedCutoff(now))) ||
      before(message, toConfirmedCutoff(now)))
  const sendersOf = (found: StoredSubmission[]) =>
    new Set(found.flatMap(({ senderEmail }) => (senderEmail ? [senderEmail] : [])))

  return {
    messages,
    async formEmailSettings(id) {
      const found = form(id)
      if (!found) return null
      return {
        emails: (found.emails ?? []).map((setting) => ({ ...setting })),
        fields: fieldsOf(found),
      }
    },
    async formFields(id) {
      const found = form(id)
      return found ? fieldsOf(found) : null
    },
    async holdEmails(submission, emails) {
      const message = messages.find(({ id }) => id === submission)
      if (message) message.heldEmails = stored(emails)
    },
    async waitingFor(senderEmail) {
      return waiting(senderEmail).map(({ id, heldEmails }) => ({
        id,
        heldEmails: stored(heldEmails ?? []),
      }))
    },
    async clearHeldEmails(submission) {
      const message = messages.find(({ id }) => id === submission)
      if (message) message.heldEmails = null
    },
    async markConfirmed(senderEmail) {
      for (const message of waiting(senderEmail)) message.emailConfirmed = true
    },
    async oldEnoughToDelete(now) {
      return messages.filter(deletableAt(now)).map((message): SubmissionAge => ({
        id: message.id,
        createdAt: message.createdAt ?? '',
        form: message.form ?? null,
        senderEmail: message.senderEmail,
        emailConfirmed: message.emailConfirmed,
        retentionHold: message.retentionHold ?? false,
      }))
    },
    async formsAskingForEmail() {
      return new Set(Object.keys(forms).filter((id) => asksForEmail(form(id)?.fields ?? [])))
    },
    async sendersSince(cutoff) {
      return sendersOf(messages.filter((m) => m.createdAt !== undefined && !before(m, cutoff)))
    },
    async deleteStillExpired(ids, now) {
      const going = messages.filter((m) => ids.includes(m.id) && deletableAt(now)(m))
      for (const message of going) messages.splice(messages.indexOf(message), 1)
      return going.length
    },
    async sendersWithMessages(emails) {
      return sendersOf(messages.filter((m) => m.senderEmail && emails.includes(m.senderEmail)))
    },
  }
}

/** A sender that keeps every email it is handed, in order, and sends none. */
export function recordingFormEmailSender(): FormEmailSender & { sent: HeldEmail[] } {
  const sent: HeldEmail[] = []
  return {
    sent,
    async send(email) {
      sent.push(stored(email))
    },
  }
}

/**
 * Contact forms' flows on the in-memory store, as `cms.ts` binds them on the real one: these forms,
 * by id, and these messages (or the store the test gives), a recording sender, no email cap and a
 * silent log unless the test gives its own.
 */
export function inMemoryContact(
  forms: Record<ItemId, Partial<FormEmailSettings>> = {},
  {
    messages = [],
    submissions = inMemorySubmissions(forms, messages),
    sender = recordingFormEmailSender(),
    cap = (emails) => emails,
    log = { error() {} },
  }: Partial<ContactFlowDeps> & { messages?: StoredSubmission[] } = {},
): ContactFlows {
  return contactFlows({ submissions, sender, cap, log })
}
