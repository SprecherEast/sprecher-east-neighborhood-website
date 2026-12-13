import { withSenderNote, type HeldEmail } from '../domain/heldEmail'
import type { ContactLog, FormEmailSender, SubmissionStore } from '../domain/ports'

/** What releasing a sender's messages needs. */
export type ConfirmSenderDeps = {
  submissions: Pick<SubmissionStore, 'waitingFor' | 'clearHeldEmails' | 'markConfirmed'>
  sender: FormEmailSender
  /** The site-wide email cap: the emails that may go out now, the rest dropped (decision 0004). */
  cap: (emails: HeldEmail[]) => HeldEmail[]
  log: ContactLog
}

/** A failure's kind for the log, never its message, which may hold an address. */
const kindOf = (error: unknown) => (error instanceof Error ? error.name : 'error')

/**
 * The sender confirmed their address (#287): sends the emails each of their waiting messages holds,
 * each marked confirmed, within the site-wide cap, then marks the messages confirmed. A message's
 * emails are cleared before they're sent, so a second click sends nothing; a message that fails, or
 * an email that fails to send, is logged and stops no other. The messages stay in the admin either
 * way.
 */
export async function confirmSender(deps: ConfirmSenderDeps, senderEmail: string): Promise<void> {
  const { submissions, log } = deps
  for (const { id, heldEmails } of await submissions.waitingFor(senderEmail)) {
    await releaseOne(deps, id, heldEmails, senderEmail).catch((error: unknown) =>
      log.error(`Held emails of form submission ${id} could not be released (${kindOf(error)})`),
    )
  }
  await submissions.markConfirmed(senderEmail)
}

/** Clears one message's held emails, then sends them, marked confirmed, within the cap. */
async function releaseOne(
  { submissions, sender, cap, log }: ConfirmSenderDeps,
  id: string,
  held: HeldEmail[],
  senderEmail: string,
): Promise<void> {
  if (held.length === 0) return
  await submissions.clearHeldEmails(id)
  for (const email of cap(withSenderNote(held, senderEmail))) {
    try {
      await sender.send(email)
    } catch (error) {
      log.error(`Held email of form submission ${id} could not be sent (${kindOf(error)})`)
    }
  }
}
