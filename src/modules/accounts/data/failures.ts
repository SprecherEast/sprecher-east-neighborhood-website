import 'server-only'

import { APIError } from 'payload'

import type {
  PasswordChangeOutcome,
  PasswordResetOutcome,
  PasswordSignInOutcome,
} from '../domain/ports'
import type { ConfirmationOutcome, SignUpOutcome } from '../domain/signUpPorts'

// Payload refuses with an APIError carrying an HTTP status; these turn it into the module's own
// words, the same split the sign-in and password forms made by status before (#204). Only a
// refusal becomes an answer: any other failure is ours, thrown on so the use case logs it.

/** The status Payload gave the error, or 500 when it isn't one of Payload's refusals. */
const statusOf = (error: unknown): number => (error instanceof APIError ? error.status : 500)

/**
 * Whether Payload refused the credentials (wrong password, unknown email, locked or unverified
 * account) rather than failing on our side.
 */
export const isRefusal = (error: unknown): boolean => statusOf(error) < 500

/**
 * Runs a step against Payload: what it answers is the answer, a refusal `refusal` names becomes
 * that outcome, and any other failure is thrown on, the error itself.
 */
export async function orRefusal<Answer, Refusal>(
  step: () => Promise<Answer>,
  refusal: (error: unknown) => Refusal | null,
): Promise<Answer | Refusal> {
  try {
    return await step()
  } catch (error) {
    const outcome = refusal(error)
    if (outcome === null) throw error
    return outcome
  }
}

/** Any refusal below 500 is `refused`, so no answer reveals whether an account exists. */
export function signInRefusal(error: unknown): Extract<PasswordSignInOutcome, 'refused'> | null {
  return isRefusal(error) ? 'refused' : null
}

/**
 * Payload refuses a new account (400) when another already uses the address; the form was parsed
 * before, so any refusal below 500 is the address taken, as sign-up has always read it (#187).
 */
export function signUpRefusal(error: unknown): Extract<SignUpOutcome, 'address-taken'> | null {
  return isRefusal(error) ? 'address-taken' : null
}

/** 401 and 403: the session is gone or no longer allowed; 400: Payload refused the password. */
export function passwordChangeRefusal(
  error: unknown,
): Extract<PasswordChangeOutcome, 'signed-out' | 'rejected'> | null {
  const status = statusOf(error)
  if (status === 401 || status === 403) return 'signed-out'
  if (status === 400) return 'rejected'
  return null
}

/** 403: Payload doesn't know the token or it expired; 400: Payload refused the password. */
export function resetRefusal(
  error: unknown,
): Extract<PasswordResetOutcome, 'invalid-link' | 'rejected'> | null {
  const status = statusOf(error)
  if (status === 403) return 'invalid-link'
  if (status === 400) return 'rejected'
  return null
}

/**
 * Any refusal while confirming from a link is a dead link, as the verify page has always read it
 * (#187): 403 when Payload doesn't know the token or it was used. Setting the password a resent
 * link chose reads its refusals the same way, inside `setPasswordFromVerification`.
 */
export function confirmationRefusal(
  error: unknown,
): Extract<ConfirmationOutcome, 'invalid-link'> | null {
  return isRefusal(error) ? 'invalid-link' : null
}
