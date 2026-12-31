import { message, type OutgoingEmail } from '@/platform/lib'

import type { NotedPasskey } from '../domain/ports'
import { SOCIAL_PROVIDER_NAMES, type SocialProvider } from '../domain/socialSignIn'
import { toEmailDay, toEmailWhen } from './emailWhen'
import { toNoteEmail } from './noteEmail'

/**
 * The note sent to an account's own address after its password is reset (#1353, decision 0020).
 * A reset ends every session but keeps a connected Google login and the passkeys (the owner's
 * choice, 2026-12-05), so the note lists what can still log in: the control for someone who got in
 * with a stolen password and connected their own Google or added a passkey. Each method is on its
 * own line, apart from the advice. It holds no link at all, like the other account notes; a passkey
 * label is the resident's own text, cut to letters, numbers and a few marks by `toPasskeyLabel`
 * when it was saved, and escaped in the HTML. The subject is fixed. A Google login is listed even
 * while Google sign-in is switched off, since it logs in again once it is on; the contact form is
 * then the way to have it removed. The fixed text keeps to the brand voice's email length; the list
 * itself is the account's data and may run longer (up to the passkey cap). The sentences are the
 * message catalog's.
 */
export function toPasswordResetNote({
  at,
  providers,
  passkeys,
}: {
  at: Date
  providers: readonly SocialProvider[]
  passkeys: readonly NotedPasskey[]
}): OutgoingEmail {
  const intro = message('accounts.note.passwordReset.intro', { when: toEmailWhen(at) })
  const methods = [
    ...providers.map((provider) => SOCIAL_PROVIDER_NAMES[provider]),
    ...passkeys.map(({ label, addedAt }) =>
      message('accounts.note.passwordReset.passkey', { label, day: toEmailDay(addedAt) }),
    ),
  ]
  const outro = `${message('accounts.note.passwordReset.notYou')} ${message('accounts.note.passwordReset.removeOne')}`
  const paragraphs =
    methods.length === 0
      ? [intro, message('accounts.note.passwordReset.onlyPassword'), outro]
      : [intro, message('accounts.note.passwordReset.stillLogIn'), ...methods, outro]
  return toNoteEmail(message('accounts.note.passwordReset.subject'), paragraphs)
}
