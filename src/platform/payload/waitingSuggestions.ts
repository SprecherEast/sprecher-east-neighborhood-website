import type { PayloadRequest, Where } from 'payload'

import type { SortCursor } from '@/platform/lib'

import { afterCursor, keysetSort } from './keyset'
import { type Collection, findPublished } from './suggestionRecord'

/*
 * The review queue's read of the suggestion store (#2041), beside the reads of one item in
 * `suggestionRecord.ts`.
 */

/** How many suggestions the queue reads at a time, at least. */
const WAITING_BATCH = 50

/**
 * The suggestions waiting for review, newest filed first, at most `limit` (a whole number): items
 * whose latest version is a `suggested` draft (read from the drafts, since a status saved as a
 * draft is only in the version history) and whose live row is not published. Read with access bypassed, as
 * the review rules read an item: the caller decides who may see the list. They are read `batch`
 * at a time, with no count, each batch after the last item read (by filing time, then id), so an
 * item leaving the queue between two reads moves nothing on. An item is listed once, though the
 * drafts can give it twice: two versions both marked latest, saved at the same time or caught
 * between Payload's writing of a new version and its unmarking of the one before.
 */
export async function findWaiting(
  req: PayloadRequest,
  collection: Collection,
  limit: number,
  batch = Math.max(limit, WAITING_BATCH),
) {
  const waiting: { id: number; title: string }[] = []
  const seen = new Set<number>()
  // From the drafts, each field is the latest version's: a latest version that is a publish is
  // live, so the query leaves it out rather than the live check below
  const suggested: Where = {
    and: [{ moderationStatus: { equals: 'suggested' } }, { _status: { equals: 'draft' } }],
  }
  let after: SortCursor | null = null
  while (waiting.length < limit) {
    const where: Where = after
      ? { and: [suggested, afterCursor('createdAt', 'desc', after)] }
      : suggested
    const { docs } = await req.payload.find({
      collection,
      draft: true,
      where,
      sort: keysetSort('createdAt', 'desc'),
      select: { title: true, createdAt: true },
      limit: batch,
      pagination: false,
      depth: 0,
      overrideAccess: true,
    })
    // Each id is marked as it is kept, so a second row of it in the same batch is dropped too
    const fresh = docs.filter(({ id }) => {
      if (seen.has(id)) return false
      seen.add(id)
      return true
    })
    const ids = fresh.map(({ id }) => id)
    const live =
      ids.length === 0 ? [] : await findPublished(req, collection, { id: { in: ids } }, [])
    const liveIds = new Set(live.map(({ id }) => id))
    waiting.push(...fresh.filter(({ id }) => !liveIds.has(id)))
    const last = docs.at(-1)
    if (!last || docs.length < batch) break
    after = { key: last.createdAt, id: last.id }
  }
  return waiting.slice(0, limit)
}
