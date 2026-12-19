'use server'

// Server actions are public endpoints: anyone can call them with any input
// (https://nextjs.org/docs/app/guides/data-security). Each one parses its input again and finds
// the account from the session, never from what the caller sends. The time a use case checks
// against is read here, on the server, never taken from the caller: the moment of the request, or
// the server's clock where a use case reads the time again later (#1904).

import { parseClientIp } from '@/platform/lib'
import { nextBackgroundTasks, nextWebRequest } from '@/platform/service/next'
import { TurnstileVerifier } from '@/platform/turnstile/turnstileVerifier'

import { addPasskeySchema } from './domain/addPasskey'
import {
  connectGoogleSchema,
  type ConnectGoogleFailure,
  type DisconnectGoogleFailure,
} from './domain/googleLink'
import {
  forgotPasswordSchema,
  passwordChangeSchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
  verifyAccountSchema,
} from './domain/credentials'
import type { AddPasskeyFailure, StartAddPasskeyResult } from './domain/addPasskey'
import { removePasskeySchema, type RemovePasskeyFailure } from './domain/removePasskey'
import {
  passkeySignInSchema,
  type PasskeySignInFailure,
  type StartPasskeySignInResult,
} from './domain/signInWithPasskey'
import type {
  ActionResult,
  ForgotPasswordFailure,
  PasswordFailure,
  ResetPasswordFailure,
  SignedInAccount,
  SignInFailure,
  SignUpFailure,
  VerifyAccountFailure,
} from './domain/types'
import { accountsAdapter } from './data/adapter'
import { finishAddPasskey, startAddPasskey } from './application/addPasskey'
import { removePasskey as removeOwnPasskey } from './application/removePasskey'
import { changeOwnPassword } from './application/changeOwnPassword'
import { connectGoogleWithPassword } from './application/connectGoogle'
import { disconnectGoogle as disconnectOwnGoogle } from './application/disconnectGoogle'
import { getAccountSummary } from './application/getAccountSummary'
import type { PublicRequest } from './application/guardPublicRequest'
import { requestPasswordReset } from './application/requestPasswordReset'
import { resetPasswordFromLink } from './application/resetPasswordFromLink'
import { signInWithPassword } from './application/signInWithPassword'
import { finishPasskeySignIn, startPasskeySignIn } from './application/signInWithPasskey'
import { signUpResident } from './application/signUpResident'
import { verifyAccountFromLink } from './application/verifyAccountFromLink'

// The robot check on the public forms that send email (decision 0003)
const robotCheck = new TurnstileVerifier()

// The store of accounts the password, sign-up and confirmation flows use, its sessions, the
// passkeys, challenges, ceremony, relying party and mail adding, removing and signing in with one
// use, and the provider links and parked answers connecting and disconnecting Google use:
// Payload's, through its adapter, for the request Next.js is answering (decision 0026 §3.2)
const {
  accounts,
  signUps,
  sessions,
  passkeys,
  challenges,
  ceremony,
  relyingParty,
  providerLinks,
  pendingLinks,
  emails,
  adminPath,
} = accountsAdapter.on(nextWebRequest)

/** The connection's IP, from the request's headers (the per-IP limits' key). */
const clientIp = async () => parseClientIp(await nextWebRequest.headers())

/** The robot-check token the form sent (anything else is none) and the connection's IP. */
async function toPublicRequest(robotCheckToken: unknown): Promise<PublicRequest> {
  const token = typeof robotCheckToken === 'string' ? robotCheckToken : null
  return { token, ip: await clientIp() }
}

/** Signs in with an email and password. Input that doesn't parse reads like a wrong password. */
export async function signIn(input: unknown): Promise<ActionResult<SignInFailure>> {
  const parsed = signInSchema.safeParse(input)
  if (!parsed.success) return { ok: false, failure: 'wrong-credentials' }
  return signInWithPassword(accounts, parsed.data)
}

/** Signs out of this session and clears the auth cookie. */
export async function signOut(): Promise<void> {
  await sessions.end()
}

/**
 * Changes the signed-in account's own password, after checking its current one. There is no way
 * to name another account.
 */
export async function changePassword(input: unknown): Promise<ActionResult<PasswordFailure>> {
  const parsed = passwordChangeSchema.safeParse(input)
  if (!parsed.success) return { ok: false, failure: 'rejected' }
  return changeOwnPassword(accounts, parsed.data)
}

/**
 * Asks for the options to add a passkey to the signed-in account (#1314). Takes no input: the
 * account comes from the session, which must be a recent sign-in. Fixed failure codes only.
 */
export async function getPasskeyOptions(): Promise<StartAddPasskeyResult> {
  return startAddPasskey(
    { passkeys, challenges, ceremony, sessions, relyingParty },
    new Date(),
    await clientIp(),
  )
}

/**
 * Adds the passkey the browser made, to the signed-in account only (#1314). The input is the
 * browser's answer and an optional label, parsed again; there is no way to name an account.
 * Input that doesn't parse is the same one failure as any other refusal.
 */
export async function addPasskey(input: unknown): Promise<ActionResult<AddPasskeyFailure>> {
  const parsed = addPasskeySchema.safeParse(input)
  if (!parsed.success) return { ok: false, failure: 'failed' }
  return finishAddPasskey(
    { passkeys, challenges, ceremony, sessions, relyingParty, emails },
    () => new Date(),
    parsed.data,
    nextBackgroundTasks,
  )
}

/**
 * Removes one of the signed-in account's own passkeys (#1316). The input is the passkey's id only,
 * parsed again; there is no way to name an account, and another account's passkey is refused like
 * a missing one. The session must be a recent sign-in. Input that doesn't parse is the one
 * `failed`.
 */
export async function removePasskey(input: unknown): Promise<ActionResult<RemovePasskeyFailure>> {
  const parsed = removePasskeySchema.safeParse(input)
  if (!parsed.success) return { ok: false, failure: 'failed' }
  return removeOwnPasskey(
    { passkeys, sessions, emails },
    new Date(),
    parsed.data,
    nextBackgroundTasks,
  )
}

/**
 * Asks for the options to log in with a passkey (#1315). Takes no input and names no account: the
 * passkeys are discoverable, so the device offers its own. Fixed failure codes only.
 */
export async function getPasskeyLoginOptions(): Promise<StartPasskeySignInResult> {
  return startPasskeySignIn({ challenges, ceremony, relyingParty }, new Date(), await clientIp())
}

/**
 * Logs in with the passkey the browser answered with (#1315). The input is the browser's answer
 * and the "Keep me signed in" box, parsed again; there is no way to name an account. Input that
 * doesn't parse is the same one failure as any other refusal, so none says whether an account
 * exists.
 */
export async function logInWithPasskey(
  input: unknown,
): Promise<ActionResult<PasskeySignInFailure>> {
  const parsed = passkeySignInSchema.safeParse(input)
  if (!parsed.success) return { ok: false, failure: 'failed' }
  return finishPasskeySignIn(
    { accounts, passkeys, challenges, ceremony, sessions, relyingParty },
    new Date(),
    parsed.data,
  )
}

/**
 * Connects Google to the account whose email Google verified, once its password checks out, and
 * signs in (#1338). The input is the password only, parsed again: no account or email can be
 * named. Input that doesn't parse is the same one failure as any other refusal, so none says
 * whether an account exists.
 */
export async function connectGoogle(input: unknown): Promise<ActionResult<ConnectGoogleFailure>> {
  const parsed = connectGoogleSchema.safeParse(input)
  if (!parsed.success) return { ok: false, failure: 'failed' }
  return connectGoogleWithPassword(
    { pendingLinks, accounts, providerLinks, sessions, emails },
    () => new Date(),
    parsed.data,
    await clientIp(),
    nextBackgroundTasks,
  )
}

/**
 * Disconnects Google from the signed-in account (#1353). Takes no input: the account comes from the
 * session, which must be a recent sign-in. Fixed failure codes only.
 */
export async function disconnectGoogle(): Promise<ActionResult<DisconnectGoogleFailure>> {
  return disconnectOwnGoogle({ providerLinks, sessions, emails }, new Date(), nextBackgroundTasks)
}

/**
 * Emails a link to reset a forgotten password. `robotCheckToken` is the Turnstile token the form
 * got (#282). Input that doesn't parse, a failed robot check and too many requests are refused;
 * past those, the answer is the same whether or not an account uses the email.
 */
export async function forgotPassword(
  input: unknown,
  robotCheckToken?: unknown,
): Promise<ActionResult<ForgotPasswordFailure>> {
  const parsed = forgotPasswordSchema.safeParse(input)
  if (!parsed.success) return { ok: false, failure: 'rejected' }
  return requestPasswordReset(
    accounts,
    new Date(),
    parsed.data,
    await toPublicRequest(robotCheckToken),
    robotCheck,
    nextBackgroundTasks,
  )
}

/** Sets a new password from a reset link's token. Input that doesn't parse is refused. */
export async function resetPassword(input: unknown): Promise<ActionResult<ResetPasswordFailure>> {
  const parsed = resetPasswordSchema.safeParse(input)
  if (!parsed.success) return { ok: false, failure: 'rejected' }
  return resetPasswordFromLink(accounts, parsed.data)
}

/**
 * Creates a guest account and has the store email its confirmation link (#187). The role is
 * always guest. `robotCheckToken` is the Turnstile token the form got (decision 0007). Input
 * that doesn't parse, a failed robot check and too many sign-ups are refused; past those, the
 * answer is the same whether or not an account already uses the email.
 */
export async function signUp(
  input: unknown,
  robotCheckToken?: unknown,
): Promise<ActionResult<SignUpFailure>> {
  const parsed = signUpSchema.safeParse(input)
  if (!parsed.success) return { ok: false, failure: 'rejected' }
  return signUpResident(
    signUps,
    () => new Date(),
    parsed.data,
    await toPublicRequest(robotCheckToken),
    robotCheck,
    nextBackgroundTasks,
  )
}

/**
 * Confirms an account from its link's token, once the robot check passes (#303), through the
 * adapter's sign-ups. Input that doesn't parse is a dead link.
 */
export async function verifyAccount(
  input: unknown,
  robotCheckToken?: unknown,
): Promise<ActionResult<VerifyAccountFailure>> {
  const parsed = verifyAccountSchema.safeParse(input)
  if (!parsed.success) return { ok: false, failure: 'invalid-link' }
  const token = typeof robotCheckToken === 'string' ? robotCheckToken : null
  return verifyAccountFromLink(signUps, parsed.data, token, robotCheck)
}

/**
 * The header's view of who is signed in, or null, with the admin's address for staff only. An
 * action, not a server render, because most pages are static and the header stays mounted across
 * navigation.
 */
export async function getSignedInAccount(): Promise<SignedInAccount | null> {
  const summary = await getAccountSummary(sessions)
  if (!summary) return null
  return summary.staff
    ? { name: summary.name, staff: true, adminPath }
    : { name: summary.name, staff: false }
}
