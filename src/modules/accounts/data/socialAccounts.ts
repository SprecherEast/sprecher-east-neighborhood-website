import { randomBytes } from 'node:crypto'

import type { PayloadRequest } from 'payload'

import type { User } from '@/payload-types'
import { ROLES, type WebRequest } from '@/platform/lib'
import { SOCIAL_SIGN_IN_CONTEXT } from '@/platform/payload/hookContextKeys'
import { toItemId, toStoredId } from '@/platform/payload/storedId'

import type { AccountId } from '../domain/ids'
import type { PendingLink } from '../domain/ports'
import { SOCIAL_FLOW_COOKIE, SOCIAL_FLOW_TTL_MS, type SocialFlow } from '../domain/socialCookies'
import {
  toAccountName,
  type SocialAccount,
  type SocialProvider,
} from '../domain/socialSignIn'
import { toFlowCookieData, toSocialFlow } from './cookieContents'
import { readSignedValue, signValue } from './signedValue'
import { hostCookie, signingKeyFor } from './authCookies'
import { payloadFor, sitePayload } from './sitePayload'

// The account side of a sign-in without a password (#188, decision 0020): finding and creating
// accounts, and the signed flow cookie. Starting the session is `data/session.ts`. An account's id
// is the core's text (#1908): one that is no stored id names nothing and never reaches a query.

/** The account field that holds each provider's subject: the identity, never the email. */
const SOCIAL_SUBJECT_FIELDS = {
  google: 'googleSub',
} as const satisfies Record<SocialProvider, keyof User>

/** A password nobody knows, for an account a provider creates: Payload's accounts need one. */
const unknownPassword = () => randomBytes(32).toString('base64url')

/** What the sign-in rule needs to know about an account. */
type AccountRow = {
  id: number
  role?: string | null
  _verified?: boolean | null
  lockUntil?: string | null
  email?: string
}

const toSocialAccount = (row: AccountRow): SocialAccount => ({
  id: toItemId(row.id),
  role: row.role ?? ROLES.guest,
  verified: row._verified !== false,
  lockedUntil: row.lockUntil ? new Date(row.lockUntil) : null,
})

/** The account this provider's subject is linked to, or null. */
export async function findAccountBySubject(
  provider: SocialProvider,
  subject: string,
): Promise<SocialAccount | null> {
  const payload = await sitePayload()
  // The database adapter, as Payload's own login reads accounts: it returns `lockUntil` and
  // `_verified`, which the collection's access never shows
  const row = (await payload.db.findOne({
    collection: 'users',
    where: { [SOCIAL_SUBJECT_FIELDS[provider]]: { equals: subject } },
  })) as AccountRow | null
  return row ? toSocialAccount(row) : null
}

/** The account with this id, or null: who a passkey belongs to, for the sign-in rule (#1315). */
export async function findAccountById(account: AccountId): Promise<SocialAccount | null> {
  const id = toStoredId(account)
  if (id === null) return null
  const payload = await sitePayload()
  const row = (await payload.db.findOne({
    collection: 'users',
    where: { id: { equals: id } },
  })) as AccountRow | null
  return row ? toSocialAccount(row) : null
}

/** The account that uses this email, or null. */
export async function findAccountByEmail(email: string): Promise<SocialAccount | null> {
  const payload = await sitePayload()
  const row = (await payload.db.findOne({
    collection: 'users',
    where: { email: { equals: email } },
  })) as AccountRow | null
  return row ? toSocialAccount(row) : null
}

/**
 * Whether this account already has an identity from the provider linked; a CMS hook's inside its
 * own request (`req`).
 */
export async function hasLinkedSubject(
  account: AccountId,
  provider: SocialProvider,
  req?: PayloadRequest,
): Promise<boolean> {
  const accountId = toStoredId(account)
  if (accountId === null) return false
  const payload = await payloadFor(req)
  const { totalDocs } = await payload.db.count({
    collection: 'users',
    where: {
      and: [{ id: { equals: accountId } }, { [SOCIAL_SUBJECT_FIELDS[provider]]: { exists: true } }],
    },
    req,
  })
  return totalDocs > 0
}

/**
 * Links the provider's identity to the account, only while the account has none: one conditional
 * UPDATE, so two links at once keep one (#1338, decision 0020). The subject column is unique, so
 * an identity already on any account is refused by the database even if two accounts race for
 * it. True when this call wrote the link. The caller has already checked who may link.
 */
export async function linkSubject(
  account: AccountId,
  provider: SocialProvider,
  subject: string,
): Promise<boolean> {
  const accountId = toStoredId(account)
  if (accountId === null) return false
  const payload = await sitePayload()
  const field = SOCIAL_SUBJECT_FIELDS[provider]
  try {
    const written = await payload.db.updateOne({
      collection: 'users',
      where: { and: [{ id: { equals: accountId } }, { [field]: { exists: false } }] },
      data: { [field]: subject, updatedAt: new Date().toISOString() },
    })
    return written !== null
  } catch (error) {
    // The unique column refusing a subject another account holds is an answer, not a failure
    if (await findAccountBySubject(provider, subject)) return false
    throw error
  }
}

/**
 * Removes the provider's identity from the account, only while it has one: one conditional
 * UPDATE, so two disconnects at once write once (#1353, decision 0020). True when this call
 * cleared it. The caller has already checked who may disconnect.
 */
export async function unlinkSubject(
  account: AccountId,
  provider: SocialProvider,
): Promise<boolean> {
  const accountId = toStoredId(account)
  if (accountId === null) return false
  const payload = await sitePayload()
  const field = SOCIAL_SUBJECT_FIELDS[provider]
  const written = await payload.db.updateOne({
    collection: 'users',
    where: { and: [{ id: { equals: accountId } }, { [field]: { exists: true } }] },
    data: { [field]: null, updatedAt: new Date().toISOString() },
  })
  return written !== null
}

/**
 * A new guest account for a sign-in, already verified, since Google verified the email:
 * Payload sends no verification email. The role is forced to guest by the collection too.
 */
export async function createVerifiedAccount(
  profile: PendingLink & { name: string | null },
): Promise<AccountId> {
  if (!profile.email) throw new Error('No email to create an account with')
  const payload = await sitePayload()
  const account = await payload.create({
    collection: 'users',
    data: {
      name: toAccountName(profile.name),
      email: profile.email,
      password: unknownPassword(),
      role: ROLES.guest,
      _verified: true,
      [SOCIAL_SUBJECT_FIELDS[profile.provider]]: profile.subject,
    },
    depth: 0,
    disableVerificationEmail: true,
    // Visitors can't create accounts (`create: isAdmin`), and `_verified` and the subject are
    // server-only: the server builds all of it from the provider's checked answer
    overrideAccess: true,
    context: { [SOCIAL_SIGN_IN_CONTEXT]: true },
  })
  return toItemId(account.id)
}

// The signed flow cookie, with its own key derived from Payload's secret (`signingKeyFor`), set and
// read on the request it is given (the Web request port, #1899)

/** Keeps a new sign-in's checks in this browser for the callback. */
export async function saveSocialFlow(web: WebRequest, flow: SocialFlow, now: Date): Promise<void> {
  const value = signValue(
    toFlowCookieData(flow),
    await signingKeyFor('social-flow'),
    now,
    SOCIAL_FLOW_TTL_MS,
  )
  await (await hostCookie(web, SOCIAL_FLOW_COOKIE)).set(value, SOCIAL_FLOW_TTL_MS / 1000)
}

/** The sign-in this browser started, or null. Clears it, so the browser sends it no more; the server keeps no record of it. */
export async function takeSocialFlow(web: WebRequest, now: Date): Promise<SocialFlow | null> {
  const cookie = await hostCookie(web, SOCIAL_FLOW_COOKIE)
  const value = await cookie.read()
  await cookie.clear()
  return toSocialFlow(readSignedValue(value, await signingKeyFor('social-flow'), now))
}
