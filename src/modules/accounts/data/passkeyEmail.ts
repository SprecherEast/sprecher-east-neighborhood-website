import { message, type OutgoingEmail } from '@/platform/lib'

import { toEmailWhen } from './emailWhen'
import { toNoteEmail } from './noteEmail'

/**
 * The note sent to an account's own address when a passkey is added (#1314, decision 0021). It is
 * the control for someone who got in with a stolen password and added their own passkey, so it
 * names the label and the time and says what to do. It holds no link at all: a link in an email
 * is the thing a phisher copies, and the person knows the way to the site. The label is the
 * resident's own text, cut to letters, numbers and a few marks by `toPasskeyLabel` so it can't carry
 * a clickable link or address; the subject is fixed. The sentences are the message catalog's.
 */
export function toPasskeyAddedEmail({ label, at }: { label: string; at: Date }): OutgoingEmail {
  // The name sits on its own line, apart from what to do, so it can't read as part of the advice
  return toNoteEmail(message('accounts.note.passkeyAdded.subject'), [
    message('accounts.note.passkeyAdded.intro', { when: toEmailWhen(at) }),
    message('accounts.note.passkeyAdded.named', { label }),
    message('accounts.note.passkeyAdded.notYou'),
  ])
}

/**
 * The note sent to an account's own address when a passkey is removed (#1316, decision 0021), by
 * the neighbor on their account page or by an admin in `/admin`: one note for both. It is the
 * control for someone who got into a session and removed the passkey that would let the owner
 * back in, so it names the label and the time and says what to do. It holds no link at all, and
 * the label is cut to letters, numbers and a few marks (`toPasskeyLabel`); the subject is fixed.
 */
export function toPasskeyRemovedEmail({ label, at }: { label: string; at: Date }): OutgoingEmail {
  return toNoteEmail(message('accounts.note.passkeyRemoved.subject'), [
    message('accounts.note.passkeyRemoved.intro', { when: toEmailWhen(at) }),
    message('accounts.note.passkeyRemoved.named', { label }),
    message('accounts.note.notYouTellUs'),
  ])
}
