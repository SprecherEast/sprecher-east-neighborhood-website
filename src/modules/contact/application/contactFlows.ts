import type { HeldEmail } from '../domain/heldEmail'
import type { ContactFlows, ContactLog, FormEmailSender, SubmissionStore } from '../domain/ports'
import { confirmSender } from './confirmSender'
import { deleteExpiredSubmissions } from './deleteExpiredSubmissions'
import { holdFormEmails } from './holdFormEmails'
import { recordSender } from './recordSender'

/** What one request's flows run on: the store, the sender, the email cap and the log. */
export type ContactFlowDeps = {
  submissions: SubmissionStore
  sender: FormEmailSender
  cap: (emails: HeldEmail[]) => HeldEmail[]
  log: ContactLog
}

/**
 * The flows Contact forms' hooks ask of the core, bound to one request's store and sender
 * (decision 0026 §3.2, the owner's decision of 2026-12-12 on #1809). `cms.ts` binds them to the
 * adapter; the hook tests bind them to the in-memory fake.
 */
export const contactFlows = (deps: ContactFlowDeps): ContactFlows => ({
  formEmailSettings: (form) => deps.submissions.formEmailSettings(form),
  recordSender: (form, rows) => recordSender(deps.submissions, form, rows),
  holdFormEmails: (submission, emails) => holdFormEmails(deps.submissions, submission, emails),
  confirmSender: (senderEmail) => confirmSender(deps, senderEmail),
  deleteExpiredSubmissions: (now) => deleteExpiredSubmissions(deps.submissions, now),
  sendersWithMessages: (emails) => deps.submissions.sendersWithMessages(emails),
})
