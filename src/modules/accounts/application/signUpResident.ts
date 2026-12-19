import type { BackgroundTasks, HumanVerifier } from '@/platform/lib'
import { logServerFailure, runUseCase } from '@/platform/service'

import type { SignUpValues } from '../domain/credentials'
import type { SignUpOutcome, SignUpStore } from '../domain/signUpPorts'
import { SIGN_UP_LIMITS } from '../domain/requestLimits'
import type { ActionResult, SignUpFailure } from '../domain/types'
import { createRequestGuard, type PublicRequest } from './guardPublicRequest'

const guard = createRequestGuard('Sign-up', SIGN_UP_LIMITS)

/**
 * Creates a guest account, which the store mails its confirmation link to (#187). First the
 * limits and the robot check (decision 0007); none of them depends on the email. Then every
 * request gets the same answer: an email an account already uses (`address-taken`) is answered
 * like a new one, and a failure is logged rather than shown, as for a reset link (#269), so no
 * answer says whether an account exists (docs/guidelines/security-access.md).
 *
 * When that account isn't confirmed yet, its link is sent again, up to the resend cap (#289),
 * after the answer, as a background task (`background`), so the reply takes no longer for it.
 * `clock` is the composition root's, read when each moment happens: the limits count back from
 * the request's start, an unfinished account is one made since the robot check passed, and a
 * resend counts its cap and is stored at the moment it runs (#1904).
 */
export async function signUpResident(
  signUps: SignUpStore,
  clock: () => Date,
  { name, email, newPassword }: SignUpValues,
  request: PublicRequest,
  verifier: HumanVerifier,
  background: BackgroundTasks,
): Promise<ActionResult<SignUpFailure>> {
  const blocked = await guard(request, verifier, clock())
  if (blocked) return { ok: false, failure: blocked }

  const startedAt = clock()
  let outcome: SignUpOutcome
  try {
    outcome = await signUps.createGuestAccount({ name, email, newPassword })
  } catch (error) {
    logServerFailure('Sign-up', error)
    // The account may be stored with its email unsent: remove it so the address isn't stuck
    await signUps
      .removeUnfinished(email, startedAt)
      .catch((cleanupError: unknown) => logServerFailure('Sign-up cleanup', cleanupError))
    return { ok: true }
  }
  // An account that already uses the email: nothing to log or undo, but if it isn't confirmed
  // yet, its owner may have lost the first link
  if (outcome === 'address-taken') {
    background.run('Sign-up verification resend', () => resendLostLink(signUps, email, clock))
  }
  return { ok: true }
}

// Resends for the same address run one after another, so two sign-ups at once can't both read
// the count before either stores it and pass the cap together. In memory: the site runs as one
// PM2 process.
const resending = new Map<string, Promise<void>>()

/**
 * Resends the confirmation link if the account is unconfirmed and under its cap; logs the rest.
 * Waits for any resend already running for this address.
 */
function resendLostLink(signUps: SignUpStore, email: string, clock: () => Date): Promise<void> {
  const next = (resending.get(email) ?? Promise.resolve()).then(() =>
    resendOnce(signUps, email, clock),
  )
  resending.set(email, next)
  void next.finally(() => {
    if (resending.get(email) === next) resending.delete(email)
  })
  return next
}

// Logs its own failure and never throws, so a failed resend doesn't stop the next one in the chain
async function resendOnce(signUps: SignUpStore, email: string, clock: () => Date): Promise<void> {
  const outcome = await runUseCase(
    'Sign-up verification resend',
    () => signUps.resendConfirmationLink(email, clock()),
    null,
  )
  if (outcome === 'capped') console.warn('Sign-up verification resend capped for an account')
}
