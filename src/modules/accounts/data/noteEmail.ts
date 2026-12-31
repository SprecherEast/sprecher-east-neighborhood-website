import { type OutgoingEmail, toEmailHtml } from '@/platform/lib'

/**
 * An email of Accounts' as all of them are laid out (#1982, #2107): the subject, then the same
 * paragraphs as plain text, a blank line between them and a line break at the end, and in the
 * site's email layout, which escapes each one, with the button when the email has one.
 */
export const toAccountEmail = (
  subject: string,
  paragraphs: readonly string[],
  button?: { label: string; href: string },
): OutgoingEmail => ({
  subject,
  text: `${paragraphs.join('\n\n')}\n`,
  html: toEmailHtml([...paragraphs], button),
})

/** A note to an account's own address: it holds no button and no link (#1982). */
export const toNoteEmail = (subject: string, paragraphs: readonly string[]): OutgoingEmail =>
  toAccountEmail(subject, paragraphs)
