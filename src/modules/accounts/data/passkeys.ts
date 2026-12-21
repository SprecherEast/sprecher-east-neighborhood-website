import { randomBytes } from 'node:crypto'

import type { PayloadRequest, Where } from 'payload'

import { toItemId, toStoredId } from '@/platform/payload/storedId'

import type { AccountId, PasskeyId } from '../domain/ids'
import type {
  NewPasskey,
  PasskeyDeviceType,
  StoredPasskey,
} from '../domain/passkeys'
import { toAccountId, type AccountRelation } from './accountRelation'
import { payloadFor, sitePayload } from './sitePayload'

// The saved passkeys and the per-account user handle (#1313, decision 0021). Written by the
// server with access bypassed: create and update are refused to everyone through the API, and no
// resident reads the collection. Reads use the database adapter, as the accounts code does, which
// returns the hidden fields too. The core's ids are read back with `toStoredId` (#1908): an id that
// is no stored id names nothing, so it is answered as a missing row and never reaches a query.

/** What a stored passkey row holds, as the database adapter returns it. */
type PasskeyRow = {
  id: number
  account: AccountRelation
  credentialId: string
  publicKey: string
  counter?: number | null
  transports?: unknown
  deviceType: string
  backedUp?: boolean | null
  label: string
  createdAt: string
  lastUsedAt?: string | null
}

const toDeviceType = (value: string): PasskeyDeviceType =>
  value === 'singleDevice' ? 'singleDevice' : 'multiDevice'

const toStoredPasskey = (row: PasskeyRow): StoredPasskey => ({
  id: toItemId(row.id),
  // A passkey row always has its account (the field is required); an empty id names nothing
  accountId: toAccountId(row.account) ?? '',
  credentialId: row.credentialId,
  publicKey: row.publicKey,
  counter: row.counter ?? 0,
  transports: Array.isArray(row.transports)
    ? row.transports.filter((t): t is string => typeof t === 'string')
    : [],
  deviceType: toDeviceType(row.deviceType),
  backedUp: row.backedUp === true,
  label: row.label,
  addedAt: new Date(row.createdAt),
  lastUsedAt: row.lastUsedAt ? new Date(row.lastUsedAt) : null,
})

/**
 * Saves a passkey, and only ever inserts: a credential ID already stored on any account refuses
 * the save and leaves the stored key as it was, so no one can replace another's key. The unique
 * credential ID decides, also for two saves at once. Anything else that fails is thrown.
 */
export async function savePasskey(
  passkey: NewPasskey,
): Promise<{ saved: true; id: PasskeyId } | { saved: false }> {
  const account = toStoredId(passkey.accountId)
  if (account === null) throw new Error('No account to hold the passkey')
  const payload = await sitePayload()
  try {
    const doc = await payload.create({
      collection: 'passkeys',
      data: {
        account,
        credentialId: passkey.credentialId,
        publicKey: passkey.publicKey,
        counter: passkey.counter,
        transports: passkey.transports,
        deviceType: passkey.deviceType,
        backedUp: passkey.backedUp,
        label: passkey.label,
      },
      depth: 0,
      overrideAccess: true,
    })
    return { saved: true, id: toItemId(doc.id) }
  } catch (error) {
    const { totalDocs } = await payload.count({
      collection: 'passkeys',
      where: { credentialId: { equals: passkey.credentialId } },
      overrideAccess: true,
    })
    if (totalDocs > 0) return { saved: false }
    throw error
  }
}

/** The passkey with this credential ID, on whichever account, or null. */
export async function findPasskeyByCredentialId(
  credentialId: string,
): Promise<StoredPasskey | null> {
  const payload = await sitePayload()
  const row = (await payload.db.findOne({
    collection: 'passkeys',
    where: { credentialId: { equals: credentialId } },
  })) as PasskeyRow | null
  return row ? toStoredPasskey(row) : null
}

/** The passkey with this id, on whichever account, or null. */
export async function findPasskeyById(passkeyId: PasskeyId): Promise<StoredPasskey | null> {
  const id = toStoredId(passkeyId)
  if (id === null) return null
  const payload = await sitePayload()
  const row = (await payload.db.findOne({
    collection: 'passkeys',
    where: { id: { equals: id } },
  })) as PasskeyRow | null
  return row ? toStoredPasskey(row) : null
}

/** An account's passkeys, oldest first; a CMS hook's inside its own request (`req`). */
export async function listPasskeys(
  account: AccountId,
  req?: PayloadRequest,
): Promise<StoredPasskey[]> {
  const accountId = toStoredId(account)
  if (accountId === null) return []
  const payload = await payloadFor(req)
  const { docs } = await payload.db.find({
    collection: 'passkeys',
    where: { account: { equals: accountId } },
    sort: 'createdAt',
    pagination: false,
    req,
  })
  return (docs as PasskeyRow[]).map(toStoredPasskey)
}

/** How many passkeys an account has, for the cap. */
export async function countPasskeys(account: AccountId): Promise<number> {
  const accountId = toStoredId(account)
  if (accountId === null) return 0
  const payload = await sitePayload()
  const { totalDocs } = await payload.db.count({
    collection: 'passkeys',
    where: { account: { equals: accountId } },
  })
  return totalDocs
}

/**
 * Records a use: the time always, and the signature counter only when `counter` is higher than
 * the stored one, in one conditional UPDATE. So two sign-ins finishing at once can't lower it,
 * and a synced passkey that always reports zero keeps zero. Says whether the counter went up.
 */
export async function recordPasskeyUse(
  passkeyId: PasskeyId,
  counter: number,
  at: Date,
): Promise<{ counterRaised: boolean }> {
  const id = toStoredId(passkeyId)
  if (id === null) return { counterRaised: false }
  const payload = await sitePayload()
  const time = at.toISOString()
  const raised = await payload.db.updateOne({
    collection: 'passkeys',
    where: { and: [{ id: { equals: id } }, { counter: { less_than: counter } }] },
    data: { counter, lastUsedAt: time, updatedAt: time },
  })
  if (raised) return { counterRaised: true }
  await payload.db.updateOne({
    collection: 'passkeys',
    where: { id: { equals: id } },
    data: { lastUsedAt: time, updatedAt: time },
    returning: false,
  })
  return { counterRaised: false }
}

/**
 * Removes the passkey, only when it belongs to this account: a count says whether there is one,
 * then the DELETE itself carries the same conditions. Says whether one went. The caller decides
 * who may (`decideRemovePasskey`); this keeps another account's passkey in place even if it is
 * asked to remove it.
 */
export async function deleteOwnPasskey(account: AccountId, passkey: PasskeyId): Promise<boolean> {
  const accountId = toStoredId(account)
  const passkeyId = toStoredId(passkey)
  if (accountId === null || passkeyId === null) return false
  const payload = await sitePayload()
  const where: Where = {
    and: [{ id: { equals: passkeyId } }, { account: { equals: accountId } }],
  }
  const { totalDocs } = await payload.db.count({ collection: 'passkeys', where })
  if (totalDocs === 0) return false
  await payload.db.deleteMany({ collection: 'passkeys', where })
  return true
}

type HandleRow = { id: number; passkeyUserHandle?: string | null }

/** The account's stored user handle, or null when none was made yet. */
export async function findUserHandle(account: AccountId): Promise<string | null> {
  const accountId = toStoredId(account)
  if (accountId === null) return null
  const payload = await sitePayload()
  const row = (await payload.db.findOne({
    collection: 'users',
    where: { id: { equals: accountId } },
  })) as HandleRow | null
  return row?.passkeyUserHandle || null
}

/**
 * The account's user handle: one random, opaque value per account, reused for every passkey it
 * adds, never the email or the database id. Written only while empty, in one conditional
 * UPDATE, so two adds at once keep one value and the loser reads the winner's. Throws for an
 * account that doesn't exist.
 */
export async function getOrCreateUserHandle(account: AccountId): Promise<string> {
  const existing = await findUserHandle(account)
  if (existing) return existing
  const accountId = toStoredId(account)
  if (accountId === null) throw new Error('No account to hold a passkey user handle')
  const payload = await sitePayload()
  const handle = randomBytes(32).toString('base64url')
  const written = (await payload.db.updateOne({
    collection: 'users',
    where: { and: [{ id: { equals: accountId } }, { passkeyUserHandle: { exists: false } }] },
    data: { passkeyUserHandle: handle, updatedAt: new Date().toISOString() },
  })) as HandleRow | null
  if (written) return handle
  const winner = await findUserHandle(account)
  if (!winner) throw new Error('No account to hold a passkey user handle')
  return winner
}
