import {
  createLocalReq,
  generateExpiredPayloadCookie,
  getFieldsToSign,
  jwtSign,
  logoutOperation,
} from 'payload'
import { addSessionToUser } from 'payload/shared'

import type { User } from '@/payload-types'
import type { WebRequest } from '@/platform/lib'
import { CURRENT_PASSWORD_CONFIRMED } from '@/platform/payload/hookContextKeys'
import { toItemId, toStoredId } from '@/platform/payload/storedId'

import type { PasswordChangeValues, SignInValues } from '../domain/credentials'
import type { AccountId } from '../domain/ids'
import type { PasswordChangeOutcome, SignInSession } from '../domain/ports'
import { sessionStartedAt } from '../domain/signInSession'
import type { CurrentUser } from '../domain/types'
import { setPayloadAuthCookie } from './authCookies'
import { isRefusal } from './failures'
import { toCurrentUser } from './mappers'
import { keepSignedIn } from './rememberedSession'
import { sitePayload } from './sitePayload'

/** An account from the users collection, as Payload's auth returns it. */
type SessionAccount = User & { collection: 'users' }

// Every function here acts on the request it is given (the Web request port, #1899): its headers
// say who is signed in, and its answer carries the auth cookie.

/**
 * The Payload user this request's auth cookie belongs to, or null (Payload's own check). Only an
 * account counts: an MCP API key sent as a header authenticates as the key itself (#336).
 */
async function getSessionPayloadUser(web: WebRequest): Promise<SessionAccount | null> {
  const payload = await sitePayload()
  const { user } = await payload.auth({ headers: await web.headers() })
  if (!user || user.collection !== 'users' || !('email' in user)) return null
  return { ...user, collection: 'users' }
}

/**
 * Who is signed in for this request, or null, checked by Payload's Local API: the sessions port's
 * `current()`. Not cached here: `server.ts` asks it once per request where it binds it.
 */
export async function getCurrentUser(web: WebRequest): Promise<CurrentUser | null> {
  const user = await getSessionPayloadUser(web)
  return user ? toCurrentUser(user) : null
}

/**
 * The signed-in account and when this session began, or null when nobody is signed in (#1314,
 * decision 0021): the sessions port's `signInSession()` (#1890). Payload stores each sign-in as a
 * session with its own `createdAt` and names it in the token (`_sid`); a refresh only moves the
 * session's end, so the time is when the person really signed in. A missing session, token
 * without an id or unreadable time gives a null `signedInAt`, which counts as not recent. Not
 * cached: a step-up check must see this moment.
 */
export async function getSignInSession(web: WebRequest): Promise<SignInSession | null> {
  const user = await getSessionPayloadUser(web)
  if (!user) return null
  const sessionId = (user as { _sid?: unknown })._sid
  return {
    accountId: toItemId(user.id),
    email: user.email,
    signedInAt: sessionStartedAt(user.sessions, sessionId),
  }
}

/**
 * Signs in as Payload's own Next.js helper (`login` from `@payloadcms/next/auth`) did, without
 * Next.js: Payload's `login` operation, so a wrong password counts towards the lockout, then the
 * auth cookie set on this request with the users collection's auth settings (#234: Secure in
 * production), which lasts two hours; the same name, flags and lifetime as the helper's (#1899,
 * `setCookieHeaders.payload.test.ts`). With `rememberMe` ("Keep me signed in") the session
 * then lasts a week instead (#587). Throws Payload's error when it refuses.
 */
export async function startSession(
  web: WebRequest,
  { email, password, rememberMe }: SignInValues,
): Promise<void> {
  // As the helper asked: a sign-in also starts the job runners, if nothing started them yet
  const payload = await sitePayload({ cron: true })
  const { token } = await payload.login({ collection: 'users', data: { email, password } })
  if (token) await setPayloadAuthCookie(web, token)
  if (!rememberMe) return
  // Payload always returns the token here; if it ever stops, fail rather than keep a short sign-in
  // the person asked to be long
  if (!token) throw new Error('Payload returned no sign-in token')
  await keepSignedIn(web, token)
}

/**
 * Signs this browser in to an account, as Payload's `login` operation does once a password
 * matched: a new session on the account, the token Payload signs for it, and Payload's own auth
 * cookie, set by the shared helper with the collection's settings (Secure in production, #234).
 * The way in that isn't a password (Google, #188; a passkey, #1315) calls this once it has checked
 * the person and that the account isn't locked, unverified or an agent. `rememberMe` ("Keep me
 * signed in") then makes the session last a week instead of two hours, as for a password (#587).
 * Throws when the account is gone or Payload fails.
 */
export async function startSessionFor(
  web: WebRequest,
  account: AccountId,
  { rememberMe = false }: { rememberMe?: boolean } = {},
): Promise<void> {
  // An id that is no stored id names no account: gone, as for a deleted one
  const accountId = toStoredId(account)
  if (accountId === null) throw new Error('The account to sign in to is gone')
  const payload = await sitePayload()
  const users = payload.collections.users.config
  // The stored row, as Payload's login reads it, so the new session is added to its sessions
  const row = await payload.db.findOne<User>({
    collection: 'users',
    where: { id: { equals: accountId } },
  })
  if (!row) throw new Error('The account to sign in to is gone')
  const user = { ...row, collection: 'users' as const }
  const { sid } = await addSessionToUser({
    collectionConfig: users,
    payload,
    req: await createLocalReq({}, payload),
    user,
  })
  const { token } = await jwtSign({
    fieldsToSign: getFieldsToSign({ collectionConfig: users, email: user.email, sid, user }),
    secret: payload.secret,
    tokenExpiration: users.auth.tokenExpiration,
  })
  await setPayloadAuthCookie(web, token)
  if (rememberMe) await keepSignedIn(web, token)
}

/**
 * Ends this request's session the way `POST /api/users/logout` does: Payload forgets the session,
 * then the auth cookie is deleted. The cookie is deleted even when Payload fails to forget the
 * session, so signing out always signs this browser out.
 *
 * Not Payload's `logout` helper from `@payloadcms/next/auth`: in 3.91 it deletes the first cookie
 * whose name starts with the cookie prefix, which can be the admin's `payload-theme` instead of
 * the auth cookie, leaving the browser signed in. The auth cookie's name, domain and path come
 * from Payload's own expired cookie, so the right one is deleted.
 */
export async function endSession(web: WebRequest): Promise<void> {
  const payload = await sitePayload()
  const users = payload.collections.users
  try {
    const user = await getSessionPayloadUser(web)
    if (user) {
      await logoutOperation({ collection: users, req: await createLocalReq({ user }, payload) })
    }
  } finally {
    const { name, domain, path, secure } = generateExpiredPayloadCookie({
      collectionAuthConfig: users.config.auth,
      cookiePrefix: payload.config.cookiePrefix,
      returnCookieAsObject: true,
    })
    await web.cookies.clear(name, { domain, path, secure })
  }
}

/**
 * Sets a new password on the signed-in account only, once its current password is confirmed
 * (#233): the account comes from the session, and the users collection's access rules still
 * apply (`isAdminOrSelf`). Throws Payload's error when it refuses the new password (the adapter
 * answers it as `rejected` or `signed-out`).
 *
 * Payload keeps only this request's session when a password changes, so the browser stays signed
 * in and every other session ends, including the one the check below records.
 */
export async function setOwnPassword(
  web: WebRequest,
  { currentPassword, newPassword }: Pick<PasswordChangeValues, 'currentPassword' | 'newPassword'>,
): Promise<Exclude<PasswordChangeOutcome, 'rejected'>> {
  const user = await getSessionPayloadUser(web)
  if (!user) return 'signed-out'
  const payload = await sitePayload()
  if (!(await isPasswordFor(user.email, currentPassword))) return 'wrong-password'
  await payload.update({
    collection: 'users',
    id: user.id,
    data: { password: newPassword },
    depth: 0,
    overrideAccess: false,
    user,
    // Only now: the users collection refuses your own new password without it
    context: { [CURRENT_PASSWORD_CONFIRMED]: true },
  })
  return 'changed'
}

/**
 * Checks a password against the account with this email, with Payload's `login` operation as
 * `POST /api/users/login` runs it: a wrong one counts towards the lockout (#140), and a locked,
 * unverified or agent account is refused. The email is the caller's to choose carefully: a
 * session's own, or the one Google verified, never one the person typed beside the password. Its
 * token is dropped and no cookie is set. The session it records expires, or ends when the
 * password changes (nobody holds its token). Throws when Payload fails rather than refuses.
 */
export async function isPasswordFor(email: string, password: string): Promise<boolean> {
  const payload = await sitePayload()
  try {
    await payload.login({
      collection: 'users',
      data: { email, password },
      overrideAccess: false,
    })
    return true
  } catch (error) {
    if (isRefusal(error)) return false
    throw error
  }
}
