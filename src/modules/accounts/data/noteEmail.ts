import { type OutgoingEmail, toEmailHtml } from '@/platform/lib'

/**
 * A note as the account notes lay it out (#1982): the subject, then the same paragraphs as plain
 * text, a blank line between them and a line break at the end, and in the site's email layout,
 * which escapes each one. A note holds no button and no link.
 */
export const toNoteEmail = (subject: string, paragraphs: readonly string[]): OutgoingEmail => ({
  subject,
  text: `${paragraphs.join('\n\n')}\n`,
  html: toEmailHtml([...paragraphs]),
})
