import type { PayloadRequest, Where } from 'payload'

import { EMAIL_CONFIRMATIONS } from '../domain/paths'

// Retention's reads and deletes (the asking and confirming ones are the storage port's, in
// `data/confirmationStore.ts`, #1885). The retention task runs as nobody, so access is bypassed on
// purpose: the server decides what to delete. Each call passes `req`, as Payload expects inside a
// request.

/**
 * Deletes the records among `ids` that still match `where`, in one DELETE statement, so the
 * conditions are checked again as the rows go (Payload's `delete` finds first, then deletes each
 * id). Says how many went. The collection has no delete hooks or versions to skip.
 */
async function deleteStillMatching(
  req: PayloadRequest,
  ids: readonly number[],
  where: Where,
): Promise<number> {
  if (ids.length === 0) return 0
  const batch: Where = { id: { in: [...ids] } }
  await req.payload.db.deleteMany({
    collection: EMAIL_CONFIRMATIONS,
    where: { and: [batch, where] },
    req,
  })
  const { totalDocs: left } = await req.payload.count({
    collection: EMAIL_CONFIRMATIONS,
    where: batch,
    overrideAccess: true,
    req,
  })
  return ids.length - left
}

/**
 * Deletes unconfirmed records whose last link went out before `cutoff` (an ISO date), and says
 * how many. A record that got a new link, or was confirmed, in the meantime stays.
 */
export async function deleteUnconfirmedBefore(
  req: PayloadRequest,
  cutoff: string,
): Promise<number> {
  const expired: Where = {
    and: [{ confirmedAt: { exists: false } }, { lastSentAt: { less_than: cutoff } }],
  }
  const { docs } = await req.payload.find({
    collection: EMAIL_CONFIRMATIONS,
    where: expired,
    pagination: false,
    depth: 0,
    select: { email: true },
    overrideAccess: true,
    req,
  })
  return deleteStillMatching(
    req,
    docs.map(({ id }) => id),
    expired,
  )
}

/** Every record confirmed before `cutoff` (an ISO date): the address and its id. */
export async function findConfirmedBefore(
  req: PayloadRequest,
  cutoff: string,
): Promise<Array<{ id: number; email: string }>> {
  const { docs } = await req.payload.find({
    collection: EMAIL_CONFIRMATIONS,
    where: { confirmedAt: { less_than: cutoff } },
    pagination: false,
    depth: 0,
    select: { email: true },
    overrideAccess: true,
    req,
  })
  return docs.map(({ id, email }) => ({ id, email }))
}

/** Deletes these records if they were still confirmed before `cutoff`, and says how many. */
export async function deleteConfirmations(
  req: PayloadRequest,
  ids: readonly number[],
  cutoff: string,
): Promise<number> {
  return deleteStillMatching(req, ids, { confirmedAt: { less_than: cutoff } })
}
