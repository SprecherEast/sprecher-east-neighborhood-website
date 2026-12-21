import { message, type OutgoingEmail } from '@/platform/lib'

import { toEmailWhen } from './emailWhen'
import { toNoteEmail } from './noteEmail'

// The notes sent to an account's own address when Google is connected to it (#1338) or
// disconnected from it (#1353), decision 0020. Each holds no link at all: a link in an email is the
// thing a phisher copies, and the person knows the way to the site. Nothing from Google goes in
// them, so there is nothing to escape; the subjects are fixed. The sentences are the message
// catalog's.

/**
 * Google was connected. It is the control for someone who got in with a stolen password and
 * connected their own Google, so it names the time and says what to do.
 */
export function toGoogleConnectedEmail({ at }: { at: Date }): OutgoingEmail {
  return toNoteEmail(message('accounts.note.googleConnected.subject'), [
    message('accounts.note.googleConnected.intro', { when: toEmailWhen(at) }),
    message('accounts.note.googleConnected.ifYou'),
    message('accounts.note.googleConnected.notYou'),
  ])
}

/**
 * Google was disconnected. It is the control for someone who got into a session and removed the
 * Google login the owner uses, so it names the time and says what to do.
 */
export function toGoogleDisconnectedEmail({ at }: { at: Date }): OutgoingEmail {
  return toNoteEmail(message('accounts.note.googleDisconnected.subject'), [
    message('accounts.note.googleDisconnected.intro', { when: toEmailWhen(at) }),
    message('accounts.note.googleDisconnected.ifYou'),
    message('accounts.note.notYouTellUs'),
  ])
}
