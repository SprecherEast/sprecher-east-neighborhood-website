import { type OutgoingEmail, toEmailHtml } from '@/platform/lib'

import { toEmailDay, toEmailWhen } from './emailWhen'
import { SOCIAL_PROVIDER_NAMES, type SocialProvider } from './socialSignIn'

/** A passkey as the note names it: its label and the day it was added. */
export type ResetNotePasskey = { label: string; addedAt: Date }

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
 * itself is the account's data and may run longer (up to the passkey cap).
 */
export function toPasswordResetNote({
  at,
  providers,
  passkeys,
}: {
  at: Date
  providers: readonly SocialProvider[]
  passkeys: readonly ResetNotePasskey[]
}): OutgoingEmail {
  const intro = `The password of your Sprecher East account was reset on ${toEmailWhen(at)}, and every device was logged out.`
  const methods = [
    ...providers.map((provider) => SOCIAL_PROVIDER_NAMES[provider]),
    ...passkeys.map(({ label, addedAt }) => `Passkey “${label}”, added ${toEmailDay(addedAt)}`),
  ]
  const outro =
    'If you don’t recognize one, or you didn’t reset your password, please tell us through the contact form. You can also log in and remove a way in on your account page.'
  const paragraphs =
    methods.length === 0
      ? [intro, 'Only your new password can log in now.', outro]
      : [intro, 'Besides your new password, these can still log in:', ...methods, outro]
  return {
    subject: 'Your password was reset',
    text: `${paragraphs.join('\n\n')}\n`,
    html: toEmailHtml(paragraphs),
  }
}
