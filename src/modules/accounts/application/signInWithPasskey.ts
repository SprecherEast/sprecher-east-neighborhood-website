import { runUseCase } from '@/platform/service'

import type { PasskeyCeremony, PasskeyChallenges, PasskeyStore } from '../domain/passkeyPorts'
import { decideUsePasskey, type RelyingParty } from '../domain/passkeys'
import type { AccountStore, Sessions } from '../domain/ports'
import { PASSKEY_SIGN_IN_LIMITS } from '../domain/requestLimits'
import type {
  PasskeySignInFailure,
  PasskeySignInValues,
  StartPasskeySignInResult,
} from '../domain/signInWithPasskey'
import type { ActionResult } from '../domain/types'
import { createRequestGuard, NO_ROBOT_CHECK } from './guardPublicRequest'

// Signing in with a passkey from `/login` (#1315, decision 0021), through the passkey store, the
// challenges, the ceremony, the owner's standing and the sessions ports (#1893): two steps, with
// no account known until the answer is checked. The account signed in is the one that holds the
// verified passkey, never one the input names. Every reason that isn't "too many" is one `failed`,
// so no answer says whether an account exists or which check refused. The WebAuthn library is
// reached only through the ceremony port, and the session is the store's own (Payload's auth).

const optionsGuard = createRequestGuard('Passkey sign-in options', PASSKEY_SIGN_IN_LIMITS)

const FAILED = { ok: false, failure: 'failed' } as const

/**
 * What signing in with a passkey asks of the composition root: the store of passkeys, the owner's
 * standing, the challenges tied to this browser, the ceremony, the sessions it starts and the
 * relying party (`null` while passkeys are off).
 */
export type PasskeySignInPorts = {
  accounts: Pick<AccountStore, 'signInStanding'>
  passkeys: Pick<PasskeyStore, 'findByCredentialId' | 'findUserHandle' | 'recordUse'>
  challenges: PasskeyChallenges
  ceremony: Pick<PasskeyCeremony, 'makeAuthenticationOptions' | 'verifyPasskeyAnswer'>
  sessions: Pick<Sessions, 'startFor'>
  relyingParty(): RelyingParty | null
}

/** Asking for the options reads no account and starts no session. */
export type StartPasskeySignInPorts = Pick<
  PasskeySignInPorts,
  'challenges' | 'ceremony' | 'relyingParty'
>

/**
 * Step one: the options for the browser to ask for a passkey with. The per-connection limit comes
 * first; then the ceremony's options are made, and their challenge issued for no account and tied
 * to this browser. They name no account. `now` is the moment the composition root read for this
 * request; `ip` is the connection's address, for the limit only.
 */
export function startPasskeySignIn(
  ports: StartPasskeySignInPorts,
  now: Date,
  ip: string | null,
): Promise<StartPasskeySignInResult> {
  return runUseCase<StartPasskeySignInResult>(
    'Passkey sign-in options',
    () => start(ports, now, ip),
    FAILED,
  )
}

async function start(
  { challenges, ceremony, relyingParty: relyingPartyNow }: StartPasskeySignInPorts,
  now: Date,
  ip: string | null,
): Promise<StartPasskeySignInResult> {
  const relyingParty = relyingPartyNow()
  if (!relyingParty) return FAILED
  if (await optionsGuard({ token: null, ip }, NO_ROBOT_CHECK, now)) {
    return { ok: false, failure: 'too-many' }
  }
  const { options, challenge } = await ceremony.makeAuthenticationOptions({ relyingParty })
  await challenges.issue({ purpose: 'sign-in', challenge, account: null, now })
  return { ok: true, options }
}

/**
 * Step two: checks the browser's answer and signs in the passkey's owner. This browser's
 * challenge is taken once before anything else, so any failed answer uses it up. The credential
 * is found by its ID; the ceremony checks the signature, challenge, origin, relying party ID,
 * screen lock and counter (a framed answer is refused by the adapter); then the answer's user
 * handle must be the owner's, and the owner may be signed in to (not locked, verified, not an
 * agent). Only then are the counter and last use recorded and the session started, with "Keep me
 * signed in" when asked for. A counter that should have gone up and didn't (two sign-ins at once
 * with the same one) is refused too. Every check uses `now`, the moment the composition root
 * read for this request.
 */
export function finishPasskeySignIn(
  ports: PasskeySignInPorts,
  now: Date,
  { answer, rememberMe }: PasskeySignInValues,
): Promise<ActionResult<PasskeySignInFailure>> {
  return runUseCase<ActionResult<PasskeySignInFailure>>(
    'Passkey sign-in',
    () => finish(ports, now, { answer, rememberMe }),
    FAILED,
  )
}

async function finish(
  {
    accounts,
    passkeys,
    challenges,
    ceremony,
    sessions,
    relyingParty: relyingPartyNow,
  }: PasskeySignInPorts,
  now: Date,
  { answer, rememberMe }: PasskeySignInValues,
): Promise<ActionResult<PasskeySignInFailure>> {
  const relyingParty = relyingPartyNow()
  if (!relyingParty) return FAILED
  // The browser's challenge is used up first, whatever else is wrong, so no copy of it stays usable
  const challenge = await challenges.takeForThisBrowser({ purpose: 'sign-in', now })
  if (!challenge) return FAILED

  const passkey = await passkeys.findByCredentialId(answer.id)
  if (!passkey) return FAILED
  const verified = await ceremony.verifyPasskeyAnswer({
    answer,
    challenge: challenge.challenge,
    relyingParty,
    credential: {
      credentialId: passkey.credentialId,
      publicKey: passkey.publicKey,
      counter: passkey.counter,
      transports: passkey.transports,
    },
  })
  if (!verified) return FAILED

  const decision = decideUsePasskey({
    passkeyOwnerId: passkey.accountId,
    ownerHandle: await passkeys.findUserHandle(passkey.accountId),
    answerHandle: answer.response.userHandle ?? null,
    owner: await accounts.signInStanding(passkey.accountId),
    now,
  })
  if (!decision.ok) return FAILED

  const counterRaised = await passkeys.recordUse(passkey.id, verified.newCounter, now)
  if (!counterRaised && verified.newCounter > 0) return FAILED
  await sessions.startFor(decision.accountId, { rememberMe })
  return { ok: true }
}
