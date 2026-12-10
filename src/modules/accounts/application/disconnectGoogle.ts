import 'server-only'

import type { BackgroundTasks } from '@/platform/lib'
import { runUseCase } from '@/platform/service'

import { sendEmailToAccount } from '../data/accountEmail'
import { getSignInSession } from '../data/session'
import { unlinkSubject } from '../data/socialAccounts'
import { toGoogleDisconnectedEmail } from '../domain/googleConnectedEmail'
import type { DisconnectGoogleFailure } from '../domain/googleLink'
import { isRecentSignIn } from '../domain/signInSession'
import type { ActionResult } from '../domain/types'

// Disconnecting Google from the account page (#1353, decision 0020). The account always comes
// from the session, never from input, and the sign-in must be recent, the rule connecting Google
// and removing a passkey use. Afterwards the Google button no longer signs in to this account; the
// password, any passkeys and forgot password remain, so nobody is locked out.

const FAILED = { ok: false, failure: 'failed' } as const

/**
 * Clears the session's account's Google link, in one conditional write, and sends the account's
 * address a note with the time and no link, after the link is gone, as a background task once the
 * answer has gone out. A failed note is only logged.
 */
export function disconnectGoogle(
  background: BackgroundTasks,
): Promise<ActionResult<DisconnectGoogleFailure>> {
  return runUseCase<ActionResult<DisconnectGoogleFailure>>(
    'Google disconnect',
    () => disconnect(background),
    FAILED,
  )
}

async function disconnect(
  background: BackgroundTasks,
): Promise<ActionResult<DisconnectGoogleFailure>> {
  const session = await getSignInSession()
  const now = new Date()
  if (!session || !isRecentSignIn(session.signedInAt, now)) {
    return { ok: false, failure: 'sign-in-again' }
  }
  if (!(await unlinkSubject(session.accountId, 'google'))) return FAILED

  background.run('Google disconnected note', () =>
    sendEmailToAccount(session.email, toGoogleDisconnectedEmail({ at: now })),
  )
  return { ok: true }
}
