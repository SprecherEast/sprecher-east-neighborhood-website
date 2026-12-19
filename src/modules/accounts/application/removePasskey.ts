import type { BackgroundTasks, EmailSender } from '@/platform/lib'
import { runUseCase } from '@/platform/service'

import type { AccountId, PasskeyId } from '../domain/ids'
import { toPasskeyRemovedEmail } from '../domain/passkeyEmail'
import { decideRemovePasskey } from '../domain/passkeys'
import type { PasskeyStore } from '../domain/passkeyPorts'
import type { Sessions } from '../domain/ports'
import {
  toPasskeyListItem,
  type PasskeyListItem,
  type RemovePasskeyFailure,
  type RemovePasskeyInput,
} from '../domain/removePasskey'
import type { ActionResult } from '../domain/types'

// Seeing and removing your own passkeys on the account page (#1316, decision 0021), through the
// passkey store and the sessions ports (#1890). The account always comes from the session, never
// from input. Removing needs a recent sign-in, the same rule as adding. A passkey that is missing,
// or another account's, is the same one `failed`, so no answer says whether another account has it.

const FAILED = { ok: false, failure: 'failed' } as const

/**
 * What removing a passkey asks of the composition root: the store of passkeys, who is signed in
 * here, and the sender of the note to the account's own address.
 */
export type PasskeyRemovalPorts = {
  passkeys: PasskeyStore
  sessions: Pick<Sessions, 'signInSession'>
  emails: EmailSender
}

/** The account's passkeys for its page, as plain items. The account is the page's, from the session. */
export async function getOwnPasskeys(
  passkeys: PasskeyStore,
  account: AccountId,
): Promise<PasskeyListItem[]> {
  return (await passkeys.listFor(account)).map(toPasskeyListItem)
}

/**
 * Removes one of the session's account's passkeys. The session must be a recent sign-in and the
 * passkey must be the account's; then the store's removal carries the account in its own
 * condition too, so the passkey is removed once. Two requests at the same moment may both answer
 * ok and both send a note; that has no security effect. A good removal sends the account's address
 * the label and time, with no link, after the passkey is gone, as a background task once the
 * answer has gone out. Removing the last passkey is allowed: email and password, and forgot
 * password, remain, and no account is made from a passkey. `now` is the moment the composition
 * root read for this request.
 */
export function removePasskey(
  ports: PasskeyRemovalPorts,
  now: Date,
  { passkeyId }: RemovePasskeyInput,
  background: BackgroundTasks,
): Promise<ActionResult<RemovePasskeyFailure>> {
  return runUseCase<ActionResult<RemovePasskeyFailure>>(
    'Passkey remove',
    () => remove(ports, now, passkeyId, background),
    FAILED,
  )
}

async function remove(
  { passkeys, sessions, emails }: PasskeyRemovalPorts,
  now: Date,
  passkeyId: PasskeyId,
  background: BackgroundTasks,
): Promise<ActionResult<RemovePasskeyFailure>> {
  const session = await sessions.signInSession()
  if (!session) return { ok: false, failure: 'sign-in-again' }
  const passkey = await passkeys.find(passkeyId)
  const decision = decideRemovePasskey({
    accountId: session.accountId,
    passkeyOwnerId: passkey?.accountId ?? null,
    signedInAt: session.signedInAt,
    now,
  })
  if (!decision.ok)
    return decision.reason === 'not-yours' ? FAILED : { ok: false, failure: 'sign-in-again' }
  if (!passkey || !(await passkeys.removeOwn(session.accountId, passkey.id))) return FAILED

  // To the session's own address, and only it
  background.run('Passkey removed note', () =>
    emails.send({ ...toPasskeyRemovedEmail({ label: passkey.label, at: now }), to: session.email }),
  )
  return { ok: true }
}
