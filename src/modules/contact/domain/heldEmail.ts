import { toSenderEmailNote } from './senderEmail'

/**
 * One of a message's emails, as the form builder made it and after the safety rules, kept on the
 * message until its sender confirms their address (#287). Our own shape: the store keeps it
 * unchanged, and it goes out with its own from, reply-to, cc and bcc, which the shared email sender
 * can't carry.
 */
export type HeldEmail = {
  to: string
  cc?: string
  bcc?: string
  from: string
  replyTo?: string
  subject: string
  html: string
}

/** Adds the line saying the sender confirmed their address (#183) to each email. */
export const withSenderNote = <E extends { html: string }>(
  emails: E[],
  senderEmail: unknown,
): E[] => {
  const note = toSenderEmailNote(senderEmail)
  return note ? emails.map((email) => ({ ...email, html: `${email.html}<p>${note}</p>` })) : emails
}
