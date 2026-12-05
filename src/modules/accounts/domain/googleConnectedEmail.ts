import { type OutgoingEmail, toEmailHtml } from '@/platform/lib'

import { toEmailWhen } from './emailWhen'

// The notes sent to an account's own address when Google is connected to it (#1338) or
// disconnected from it (#1353), decision 0020. Each holds no link at all: a link in an email is the
// thing a phisher copies, and the person knows the way to the site. Nothing from Google goes in
// them, so there is nothing to escape; the subjects are fixed.

/**
 * Google was connected. It is the control for someone who got in with a stolen password and
 * connected their own Google, so it names the time and says what to do.
 */
export function toGoogleConnectedEmail({ at }: { at: Date }): OutgoingEmail {
  const when = toEmailWhen(at)
  const intro = `Google was connected to your Sprecher East account on ${when}.`
  const same = 'If that was you, there’s nothing more to do.'
  const outro =
    'If it wasn’t you, choose “Forgot your password?” on the log in page to set a new password, then disconnect Google on your account page.'
  return {
    subject: 'Google was connected to your account',
    text: `${intro}\n\n${same}\n\n${outro}\n`,
    html: toEmailHtml([intro, same, outro]),
  }
}

/**
 * Google was disconnected. It is the control for someone who got into a session and removed the
 * Google login the owner uses, so it names the time and says what to do.
 */
export function toGoogleDisconnectedEmail({ at }: { at: Date }): OutgoingEmail {
  const when = toEmailWhen(at)
  const intro = `Google was disconnected from your Sprecher East account on ${when}. You can no longer log in with Google.`
  const same = 'If that was you, there’s nothing more to do. You can connect it again any time.'
  const outro =
    'If it wasn’t you, choose “Forgot your password?” on the log in page to set a new password, then tell us through the contact form.'
  return {
    subject: 'Google was disconnected from your account',
    text: `${intro}\n\n${same}\n\n${outro}\n`,
    html: toEmailHtml([intro, same, outro]),
  }
}
