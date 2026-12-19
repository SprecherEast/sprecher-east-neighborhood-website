import type { CollectionSlug, PayloadRequest } from 'payload'

import { toStoredId } from '@/platform/payload/storedId'

import type { AccountId } from '../domain/ids'

/*
 * The checks and clean-up Accounts' CMS hooks and retention tasks run (#1902), moved here from
 * `cms/` with the same queries; the address a reset names is now trimmed and lowercased here
 * rather than in the hook. Each runs on the hook's or task's own request (`req.payload`, with `req`
 * passed on), so it stays in that request's transaction, and none is reached by a visitor's
 * request. The adapter binds them as the port's housekeeping (`housekeepingFor`).
 */

/**
 * Whether the users collection holds no account yet (#354). The count ignores access
 * (`overrideAccess: true`): it must see every account.
 */
export async function isFirstAccount(req: PayloadRequest): Promise<boolean> {
  const { totalDocs } = await req.payload.count({ collection: 'users', overrideAccess: true, req })
  return totalDocs === 0
}

/**
 * Whether the account that uses `email` has `_verified` false, as Payload's sign-in reads it
 * (#187): accounts from before verification was turned on are verified by the migration that added
 * it, and an address no account uses is not awaiting anything.
 */
export async function isAwaitingConfirmation(email: string, req: PayloadRequest): Promise<boolean> {
  const { docs } = await req.payload.find({
    collection: 'users',
    // Payload's forgot password looks the account up the same way: the email trimmed and lowercase
    where: { email: { equals: email.trim().toLowerCase() } },
    limit: 1,
    depth: 0,
    pagination: false,
    // A visitor asking for a reset link may read no account: the server reads this one flag
    // to decide, and nothing about it reaches the visitor
    overrideAccess: true,
    showHiddenFields: true,
    req,
  })
  return docs[0]?._verified === false
}

/**
 * Those of these addresses an account uses (#274). Payload stores account emails in lowercase, like
 * the addresses asked about.
 */
export async function addressesWithAccounts(
  emails: readonly string[],
  req: PayloadRequest,
): Promise<ReadonlySet<string>> {
  if (emails.length === 0) return new Set()
  const { docs } = await req.payload.find({
    collection: 'users',
    where: { email: { in: [...emails] } },
    select: { email: true },
    pagination: false,
    depth: 0,
    // Accounts are private; the retention task runs as nobody and only learns which addresses
    // have one
    overrideAccess: true,
    req,
  })
  return new Set(docs.map(({ email }) => email))
}

/**
 * Deletes the account's passkeys and any challenge issued for it (#1313, decision 0021), each with
 * one DELETE on the database adapter, which runs no hooks: that skips the note an admin's delete of
 * one passkey sends, right, since the account is going. Neither collection has versions.
 */
export async function forgetPasskeysOf(account: AccountId, req: PayloadRequest): Promise<void> {
  // An id that is no stored id names no account, so it has nothing to forget (#1908)
  const accountId = toStoredId(account)
  if (accountId === null) return
  for (const collection of ['passkeys', 'passkey-challenges'] as const) {
    await req.payload.db.deleteMany({ collection, where: { account: { equals: accountId } }, req })
  }
}

/**
 * Deletes the rows of a short-lived collection whose `expiresAt` has passed, with one conditional
 * DELETE, and says how many. Only expired rows go: one still open stays.
 */
async function deleteExpiredRows(
  collection: CollectionSlug,
  now: Date,
  req: PayloadRequest,
): Promise<number> {
  const where = { expiresAt: { less_than: now.toISOString() } }
  const { totalDocs } = await req.payload.db.count({ collection, where, req })
  if (totalDocs === 0) return 0
  await req.payload.db.deleteMany({ collection, where, req })
  return totalDocs
}

/** The passkey challenges past their expiry (#1313): a used one expires soon after, too. */
export const deleteExpiredChallenges = (now: Date, req: PayloadRequest) =>
  deleteExpiredRows('passkey-challenges', now, req)

/** Google's answers parked for the password step, past their expiry (#1338). */
export const deleteExpiredLinkRequests = (now: Date, req: PayloadRequest) =>
  deleteExpiredRows('social-link-requests', now, req)
