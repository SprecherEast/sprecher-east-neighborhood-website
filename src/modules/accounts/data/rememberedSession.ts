import 'server-only'

import configPromise from '@payload-config'
import type { SQLiteAdapter } from '@payloadcms/db-sqlite'
import { and, eq } from '@payloadcms/db-sqlite/drizzle'
import { getPayload, jwtSign } from 'payload'

import type { WebRequest } from '@/platform/lib'

import { REMEMBER_ME_LIFETIME_MS } from '../domain/sessionLifetimes'
import { USERS } from '../domain/usersCollection'
import { setPayloadAuthCookie } from './authCookies'

/** The claims Payload signed into a sign-in token, without the times it adds when it signs. */
function readClaims(token: string): Record<string, unknown> & { id: number | string; sid: string } {
  const body = token.split('.')[1] ?? ''
  const { iat: _issuedAt, exp: _expires, ...claims } = JSON.parse(
    Buffer.from(body, 'base64url').toString('utf8'),
  ) as Record<string, unknown>
  const { id, sid } = claims
  if ((typeof id !== 'number' && typeof id !== 'string') || typeof sid !== 'string') {
    throw new Error('The sign-in token has no account or session id')
  }
  return { ...claims, id, sid }
}

/**
 * Makes the sign-in Payload just recorded last `REMEMBER_ME_LIFETIME_MS` instead of its two hours
 * (#587). Payload's `auth.tokenExpiration` is one value for every sign-in, so for the ones that
 * tick "Keep me signed in" the three things that carry the length are set here, with Payload's own
 * helpers:
 *
 * - the stored session's `expiresAt`, updated on that session's row alone: Payload deletes
 *   sessions past it the next time the account signs in anywhere, which would end this one early;
 * - the token, signed again with the same claims (the same session id, so signing out still
 *   revokes it) and the longer expiry;
 * - the auth cookie on this request, with the same name, scope and flags as Payload's, and the
 *   longer expiry.
 *
 * Call it only once the person was checked (Payload accepted the password, or the passkey was verified and the account may sign in), with the token that sign-in made. The session
 * is extended first: if a later step throws, the browser still holds the short token and the
 * server holds a session that outlives it, which is harmless.
 */
export async function keepSignedIn(web: WebRequest, token: string): Promise<void> {
  const { id, sid, ...claims } = readClaims(token)
  const payload = await getPayload({ config: configPromise })
  const seconds = REMEMBER_ME_LIFETIME_MS / 1000

  // One UPDATE of this session's own row. Not a read and a write-back of the account's whole
  // `sessions` list: that could restore a session another device's sign-out or a password
  // change just revoked, and drop one a sign-in elsewhere just added. A session that no longer
  // exists changes no row, and then nothing is extended.
  const adapter = payload.db as unknown as SQLiteAdapter
  const sessionsTable = adapter.tables[`${USERS}_sessions`]
  if (!sessionsTable) throw new Error('The users collection stores no sessions')
  const extended = await adapter.drizzle
    .update(sessionsTable)
    .set({ expiresAt: new Date(Date.now() + REMEMBER_ME_LIFETIME_MS).toISOString() })
    .where(and(eq(sessionsTable.id, sid), eq(sessionsTable._parentID, id)))
    .returning({ id: sessionsTable.id })
  if (extended.length === 0) throw new Error('The sign-in session no longer exists')

  const { token: longToken } = await jwtSign({
    fieldsToSign: { ...claims, id, sid },
    secret: payload.secret,
    tokenExpiration: seconds,
  })
  await setPayloadAuthCookie(web, longToken, seconds)
}
