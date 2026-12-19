import type { BackgroundTasks, EmailSender } from '@/platform/lib'
import { runUseCase } from '@/platform/service'

import { toGoogleDisconnectedEmail } from '../domain/googleConnectedEmail'
import type { DisconnectGoogleFailure } from '../domain/googleLink'
import type { ProviderLinks, Sessions } from '../domain/ports'
import { isRecentSignIn } from '../domain/signInSession'
import type { ActionResult } from '../domain/types'

// Disconnecting Google from the account page (#1353, decision 0020), through the provider links
// and the sessions ports (#1895). The account always comes from the session, never from input,
// and the sign-in must be recent, the rule connecting Google and removing a passkey use.
// Afterwards the Google button no longer signs in to this account; the password, any passkeys and
// forgot password remain, so nobody is locked out.

const FAILED = { ok: false, failure: 'failed' } as const

/**
 * What disconnecting Google asks of the composition root: the accounts' provider links, who is
 * signed in here, and the sender of the note to the account's own address.
 */
export type GoogleDisconnectPorts = {
  providerLinks: Pick<ProviderLinks, 'unlink'>
  sessions: Pick<Sessions, 'signInSession'>
  emails: EmailSender
}

/**
 * Clears the session's account's Google link, in one conditional write, and sends the account's
 * address a note with the time and no link, after the link is gone, as a background task once the
 * answer has gone out. A failed note is only logged. `now` is the moment the composition root
 * read for this request.
 */
export function disconnectGoogle(
  ports: GoogleDisconnectPorts,
  now: Date,
  background: BackgroundTasks,
): Promise<ActionResult<DisconnectGoogleFailure>> {
  return runUseCase<ActionResult<DisconnectGoogleFailure>>(
    'Google disconnect',
    () => disconnect(ports, now, background),
    FAILED,
  )
}

async function disconnect(
  { providerLinks, sessions, emails }: GoogleDisconnectPorts,
  now: Date,
  background: BackgroundTasks,
): Promise<ActionResult<DisconnectGoogleFailure>> {
  const session = await sessions.signInSession()
  if (!session || !isRecentSignIn(session.signedInAt, now)) {
    return { ok: false, failure: 'sign-in-again' }
  }
  if (!(await providerLinks.unlink(session.accountId, 'google'))) return FAILED

  // To the session's own address, and only it
  background.run('Google disconnected note', () =>
    emails.send({ ...toGoogleDisconnectedEmail({ at: now }), to: session.email }),
  )
  return { ok: true }
}
