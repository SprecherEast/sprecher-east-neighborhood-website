import type { BackgroundTasks, EmailSender } from '@/platform/lib'
import { runUseCase } from '@/platform/service'

import type {
  AddPasskeyFailure,
  AddPasskeyInput,
  StartAddPasskeyResult,
} from '../domain/addPasskey'
import type { PasskeyCeremony, PasskeyChallenges, PasskeyStore } from '../domain/passkeyPorts'
import { toPasskeyAddedEmail } from '../domain/passkeyEmail'
import {
  decideAddPasskey,
  DEFAULT_PASSKEY_LABEL,
  toPasskeyLabel,
  type RelyingParty,
} from '../domain/passkeys'
import type { Sessions, SignInSession } from '../domain/ports'
import { PASSKEY_OPTIONS_LIMITS, PASSKEY_OPTIONS_PER_ACCOUNT_LIMITS } from '../domain/requestLimits'
import type { ActionResult } from '../domain/types'
import { createRequestGuard, NO_ROBOT_CHECK } from './guardPublicRequest'

// Adding a passkey from the account page (#1314, decision 0021), through the passkey store, the
// challenges, the ceremony and the sessions ports (#1891): two steps, each asking again who the
// session belongs to. The account always comes from the session, never from input. Every reason
// that isn't "sign in again", "too many" or "the most passkeys" is one `failed`, and the WebAuthn
// library is reached only through the ceremony port.

const connectionGuard = createRequestGuard('Passkey options', PASSKEY_OPTIONS_LIMITS)
// The guard counts per key and calls it `ip`: here the key is the session's account
const accountGuard = createRequestGuard('Passkey options', PASSKEY_OPTIONS_PER_ACCOUNT_LIMITS)

const FAILED = { ok: false, failure: 'failed' } as const

/**
 * What adding a passkey asks of the composition root: the store of passkeys, the challenges tied
 * to this browser, the ceremony, who is signed in here, the relying party (`null` while passkeys
 * are off) and the sender of the note to the account's own address.
 */
export type AddPasskeyPorts = {
  passkeys: PasskeyStore
  challenges: PasskeyChallenges
  ceremony: PasskeyCeremony
  sessions: Pick<Sessions, 'signInSession'>
  relyingParty(): RelyingParty | null
  emails: EmailSender
}

/** Asking for the options mails nothing. */
export type StartAddPasskeyPorts = Omit<AddPasskeyPorts, 'emails'>

/** Whether the add-a-passkey card may show: the switch is on and the site address can be a relying party. */
export function arePasskeysOn({ relyingParty }: Pick<AddPasskeyPorts, 'relyingParty'>): boolean {
  return relyingParty() !== null
}

/**
 * Why this session may not add one more passkey now, or null: not signed in or not recent (both
 * mean signing in again), or the cap. Counts the account's passkeys at this moment.
 */
async function refusal(
  passkeys: PasskeyStore,
  session: SignInSession | null,
  now: Date,
): Promise<Exclude<AddPasskeyFailure, 'too-many' | 'failed'> | null> {
  const decision = decideAddPasskey({
    accountId: session?.accountId ?? null,
    existingCount: session ? await passkeys.countFor(session.accountId) : 0,
    signedInAt: session?.signedInAt ?? null,
    now,
  })
  if (decision.ok) return null
  return decision.reason === 'cap' ? 'cap' : 'sign-in-again'
}

/**
 * Step one: the options for the browser to make a passkey with. The session must be a recent
 * sign-in, and the account under the cap; then the per-connection and per-account limits; then the
 * ceremony's options are made, their challenge issued for this account and tied to this browser.
 * `now` is the moment the composition root read for this request; `ip` is the connection's
 * address, for the limit only.
 */
export function startAddPasskey(
  ports: StartAddPasskeyPorts,
  now: Date,
  ip: string | null,
): Promise<StartAddPasskeyResult> {
  return runUseCase<StartAddPasskeyResult>('Passkey options', () => start(ports, now, ip), FAILED)
}

async function start(
  { passkeys, challenges, ceremony, sessions, relyingParty: relyingPartyNow }: StartAddPasskeyPorts,
  now: Date,
  ip: string | null,
): Promise<StartAddPasskeyResult> {
  const relyingParty = relyingPartyNow()
  if (!relyingParty) return FAILED
  const session = await sessions.signInSession()
  const refused = await refusal(passkeys, session, now)
  if (refused || !session) return { ok: false, failure: refused ?? 'sign-in-again' }
  const blocked =
    (await connectionGuard({ token: null, ip }, NO_ROBOT_CHECK, now)) ??
    (await accountGuard({ token: null, ip: `account:${session.accountId}` }, NO_ROBOT_CHECK, now))
  if (blocked) return { ok: false, failure: 'too-many' }

  const { options, challenge } = await ceremony.makeRegistrationOptions({
    relyingParty,
    userName: DEFAULT_PASSKEY_LABEL,
    userHandle: await passkeys.userHandleFor(session.accountId),
    existing: (await passkeys.listFor(session.accountId)).map(({ credentialId, transports }) => ({
      credentialId,
      transports,
    })),
  })
  await challenges.issue({ purpose: 'add', challenge, account: session.accountId, now })
  return { ok: true, options }
}

/**
 * Step two: checks the browser's answer and saves the passkey on the session's account. This
 * browser's challenge is taken once before anything else, so any failed answer, and an old
 * sign-in, uses it up. The challenge must belong to the session's account, and the session must
 * still be a recent sign-in now, so the challenge's lifetime can't stretch the window. The cap is
 * counted again right before saving, since two adds at the same moment can both pass the first
 * count. A good add sends the account's address a note, after the passkey is stored, as a
 * background task once the answer has gone out. The time comes from `clock`, which the composition
 * root hands in: read once when the add begins and again once the answer is verified, so the
 * window is checked at the moment of saving and the note carries that moment.
 */
export function finishAddPasskey(
  ports: AddPasskeyPorts,
  clock: () => Date,
  { answer, label }: AddPasskeyInput,
  background: BackgroundTasks,
): Promise<ActionResult<AddPasskeyFailure>> {
  return runUseCase<ActionResult<AddPasskeyFailure>>(
    'Passkey add',
    () => finish(ports, clock, { answer, label }, background),
    FAILED,
  )
}

async function finish(
  {
    passkeys,
    challenges,
    ceremony,
    sessions,
    relyingParty: relyingPartyNow,
    emails,
  }: AddPasskeyPorts,
  clock: () => Date,
  { answer, label }: AddPasskeyInput,
  background: BackgroundTasks,
): Promise<ActionResult<AddPasskeyFailure>> {
  const relyingParty = relyingPartyNow()
  if (!relyingParty) return FAILED
  const now = clock()
  // The browser's challenge is used up first, whatever else is wrong, so no copy of it stays usable
  const challenge = await challenges.takeForThisBrowser({ purpose: 'add', now })
  const session = await sessions.signInSession()
  const early = await refusal(passkeys, session, now)
  if (early || !session) return { ok: false, failure: early ?? 'sign-in-again' }
  if (!challenge || challenge.account !== session.accountId) return FAILED

  const verified = await ceremony.verifyNewPasskey({
    answer,
    challenge: challenge.challenge,
    relyingParty,
  })
  if (!verified) return FAILED

  const addedAt = clock()
  const late = await refusal(passkeys, session, addedAt)
  if (late) return { ok: false, failure: late }
  const chosen = toPasskeyLabel(label)
  const saved = await passkeys.save({ accountId: session.accountId, ...verified, label: chosen })
  if (saved !== 'saved') return FAILED

  // To the session's own address, and only it
  background.run('Passkey added note', () =>
    emails.send({ ...toPasskeyAddedEmail({ label: chosen, at: addedAt }), to: session.email }),
  )
  return { ok: true }
}
