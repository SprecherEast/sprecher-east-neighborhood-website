import { isStoredId, toStoredId } from '@/platform/payload/storedId'

import type { AccountId } from '../domain/ids'
import { CHALLENGE_PURPOSES, toChallengeExpiry, type ChallengePurpose } from '../domain/passkeys'
import { toAccountId, type AccountRelation } from './accountRelation'
import { sitePayload } from './sitePayload'

// The one-time challenges of passkey sign-in and adding (#1313, decision 0021). Written by the
// server with access bypassed: no one may read or write the collection through an API.

/**
 * A challenge row taken once: what the answer is checked against. The row's own id stays here, in
 * the browser's cookie and the row; the core gets the challenge and the account (#1908).
 */
export type TakenChallenge = {
  id: number
  purpose: ChallengePurpose
  challenge: string
  accountId: AccountId | null
}

/** What a stored challenge row holds, as the database adapter returns it. */
type ChallengeRow = {
  id: number
  purpose: string
  challenge: string
  account?: AccountRelation
}

/**
 * Stores a challenge the library made (it is random, and the library makes it) and gives the
 * row's identifier, which is all the browser's signed cookie carries. It expires after the
 * challenge lifetime (`CHALLENGE_TTL_MS`), counted from `now`.
 */
export async function createChallenge({
  purpose,
  challenge,
  accountId,
  now,
}: {
  purpose: ChallengePurpose
  challenge: string
  accountId: AccountId | null
  now: Date
}): Promise<number> {
  const account = accountId === null ? null : toStoredId(accountId)
  // An add's challenge is for the session's own account, which the store gave: one that reads as
  // no stored id would make a challenge for no account, so it throws instead
  if (accountId !== null && account === null) throw new Error('A challenge names no account')
  const payload = await sitePayload()
  const doc = await payload.create({
    collection: 'passkey-challenges',
    data: {
      purpose,
      challenge,
      expiresAt: toChallengeExpiry(now).toISOString(),
      account,
    },
    depth: 0,
    overrideAccess: true,
  })
  return doc.id
}

/**
 * Takes the challenge once: sets `usedAt` where the identifier and purpose match, nothing used it
 * and its expiry is ahead of `now`, and gives its content only when a row came back. A replay, an
 * expired one, another purpose and two takes at the same moment all get null, so at most one
 * succeeds. Take it before verifying the answer, so a failed answer still uses it up.
 *
 * This goes to the database adapter's `updateOne` with a `where`, as `confirmOnce` does
 * (`verification/data/confirmationStore.ts`): the condition sits in the UPDATE itself. Two things
 * keep it there. The identifier is inside the `where`, never the `id` argument, which would skip
 * the conditions. And the `where` names this collection's own columns only: one that needs a join
 * is answered by reading a row first and then updating it unconditionally. Neither
 * `payload.db.deleteOne` nor the Local API's `delete` qualify: both read first, then delete by id,
 * so two requests can both get the row. The adapter doesn't set `updatedAt`, so it is set here.
 */
export async function takeChallenge({
  id,
  purpose,
  now,
}: {
  id: number
  purpose: ChallengePurpose
  now: Date
}): Promise<TakenChallenge | null> {
  if (!isStoredId(id) || !CHALLENGE_PURPOSES.includes(purpose)) return null
  const payload = await sitePayload()
  const at = now.toISOString()
  const row = (await payload.db.updateOne({
    collection: 'passkey-challenges',
    where: {
      and: [
        { id: { equals: id } },
        { purpose: { equals: purpose } },
        { usedAt: { exists: false } },
        { expiresAt: { greater_than: at } },
      ],
    },
    data: { usedAt: at, updatedAt: at },
  })) as ChallengeRow | null
  if (!row) return null
  return { id: row.id, purpose, challenge: row.challenge, accountId: toAccountId(row.account) }
}
