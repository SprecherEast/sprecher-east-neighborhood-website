import { and, eq, lt, sql } from '@payloadcms/db-sqlite/drizzle'
import type { PayloadRequest, Where } from 'payload'

import { type ItemId, relationId } from '@/platform/lib'
import type { AgentReview } from '@/payload-types'
import { sqliteTable } from '@/platform/payload/sqliteTable'
import { toItemId, toStoredId } from '@/platform/payload/storedId'

import type { ReviewedRef, ReviewLog, StoredReview } from '../../domain/ports'
import type { PendingReview, ReviewDecision, ReviewDecisions } from '../../domain/publisherPorts'
import { AGENT_REVIEWS as REVIEWS, readReviewJudgment, type ReviewStatus } from '../../domain/review'

/*
 * The review log on Payload (#2043), for one request: written and read as the server, past access,
 * since no API write reaches the collection (`cms/agentReviews.ts`), and each query passes `req`,
 * so it runs inside the call that asked. With no transactions, a new review is stored first and
 * then supersedes the item's pending reviews stored before it (lower ids), in one conditional write
 * that leaves a review the publisher claimed or held as it is: of two recorded at once, the one
 * stored last stays pending. An id that names no stored item names nothing. The publisher
 * reads and settles the pending ones through `payloadReviewDecisions` (#1976). No
 * `server-only` guard: `cms.ts` loads it through `data/adapter.ts` for `payload.config.ts`, which
 * the Payload command line loads outside Next.js.
 */

/** The reviews' table in the database, for the writes that must land on a row in one status. */
const REVIEWS_TABLE = 'agent_reviews'
/** The table Payload keeps a review's reasons in, a row each (its `hasMany` text field). */
const REASONS_TABLE = 'agent_reviews_texts'

/** The stored id of an item a review names; an id the store never gave is refused. */
function storedItem(item: string): number {
  const stored = toStoredId(item)
  if (stored === null) throw new Error('A review names an item by an id the store never gave.')
  return stored
}

/** The conditions of a pending review of this item. */
const pendingOfItem = ({ collection }: ReviewedRef, stored: number): Where[] => [
  { itemCollection: { equals: collection } },
  { itemId: { equals: stored } },
  { status: { equals: 'pending' } },
]

/**
 * A stored review as the core reads it, or `null` when it can't be used: a judgment that no longer
 * reads as a review, or a reviewer account that is gone.
 */
function toStoredReview(doc: AgentReview): StoredReview | null {
  const judgment = readReviewJudgment(doc.judgment)
  const reviewer = relationId(doc.reviewer)
  if (judgment === null || reviewer === null) return null
  const filingRun = relationId(doc.filingRun)
  return {
    id: toItemId(doc.id),
    status: doc.status,
    collection: doc.itemCollection,
    item: toItemId(doc.itemId),
    title: doc.title,
    version: doc.version,
    judgment,
    reviewer: toItemId(reviewer),
    filingRun: filingRun === null ? null : toItemId(filingRun),
    at: doc.reviewedAt,
  }
}

/** The review log as the server keeps it, inside the request `req`. */
export const payloadReviewLog = (req: PayloadRequest): ReviewLog => ({
  async record(review) {
    const item = storedItem(review.item)
    const reviewer = storedItem(review.reviewer)
    const filingRun = review.filingRun === null ? null : storedItem(review.filingRun)
    const stored = await req.payload.create({
      collection: REVIEWS,
      data: {
        itemCollection: review.collection,
        itemId: item,
        title: review.title,
        version: review.version,
        judgment: review.judgment,
        reviewer,
        filingRun,
        status: 'pending',
        reviewedAt: review.at,
      },
      depth: 0,
      overrideAccess: true,
      req,
    })
    // One conditional write, never Payload's update, which finds the rows and then writes each:
    // a review the publisher claimed or held in between would be overwritten as superseded
    const { db, table } = sqliteTable(req.payload, REVIEWS_TABLE)
    await db
      .update(table)
      .set({ status: 'superseded', decidedAt: review.at, updatedAt: new Date().toISOString() })
      .where(
        and(
          eq(table.itemCollection, review.collection),
          eq(table.itemId, item),
          eq(table.status, 'pending'),
          lt(table.id, stored.id),
        ),
      )
    return toItemId(stored.id)
  },

  async pendingOf(ref) {
    const item = toStoredId(ref.item)
    if (item === null) return null
    const { docs } = await req.payload.find({
      collection: REVIEWS,
      where: { and: pendingOfItem(ref, item) },
      sort: '-id',
      limit: 1,
      depth: 0,
      overrideAccess: true,
      req,
    })
    const doc = docs[0]
    return doc ? toStoredReview(doc) : null
  },
})

/** A pending review as the publisher reads it: its judgment as kept, read again by the publisher. */
const toPendingReview = (doc: AgentReview): PendingReview => {
  const reviewer = relationId(doc.reviewer)
  return {
    id: toItemId(doc.id),
    collection: doc.itemCollection,
    item: toItemId(doc.itemId),
    title: doc.title,
    version: doc.version,
    judgment: doc.judgment,
    reviewer: reviewer === null ? null : toItemId(reviewer),
    at: doc.reviewedAt,
  }
}

/**
 * Moves a review from the status `from` to another in one `UPDATE` that matches only a row still in
 * `from`, so of two runners that read it at once only one moves it (Payload's own `update` finds the
 * row, then writes it). The stored id when it moved; `null` when it was not in `from`, or the id is
 * none the store gave.
 */
async function moveReview(
  req: PayloadRequest,
  id: ItemId,
  from: ReviewStatus,
  to: { status: ReviewStatus; decidedAt: string | null },
): Promise<number | null> {
  const stored = toStoredId(id)
  if (stored === null) return null
  const { db, table } = sqliteTable(req.payload, REVIEWS_TABLE)
  const moved = await db
    .update(table)
    .set({ ...to, updatedAt: new Date().toISOString() })
    .where(and(eq(table.id, stored), eq(table.status, from)))
    .returning({ id: table.id })
  return moved.length === 1 ? stored : null
}

/**
 * The publisher's side of the review log (#1976), inside the request `req`, as the server: the
 * pending reviews, the fewest tries first and then the oldest; every change of status one
 * conditional write (`moveReview`), so a review is held once, or claimed by one runner and then
 * published or held once, its reasons written just before, while it is still in the status the
 * runner expects; a try counted the same way; the reviews published or claimed since a moment,
 * for the daily limit; and the claims made before a moment, left by a pass that stopped.
 */
export const payloadReviewDecisions = (req: PayloadRequest): ReviewDecisions => {
  /**
   * Replaces a review's reasons, only while it is still in `from`: each statement lands only on a
   * review in that status, and none touches the review's own row, so a status another runner just
   * wrote is never written back (Payload's own update writes the whole row it found).
   */
  async function writeReasons(stored: number, from: ReviewStatus, reasons: readonly string[]) {
    const { db } = sqliteTable(req.payload, REASONS_TABLE)
    const stillFrom = sql`EXISTS (SELECT 1 FROM ${sql.identifier(REVIEWS_TABLE)} WHERE id = ${stored} AND status = ${from})`
    const rows = sql.identifier(REASONS_TABLE)
    await db.run(
      sql`DELETE FROM ${rows} WHERE parent_id = ${stored} AND path = 'reasons' AND ${stillFrom}`,
    )
    for (const [at, reason] of reasons.entries()) {
      await db.run(
        sql`INSERT INTO ${rows} ("order", parent_id, path, text) SELECT ${at + 1}, ${stored}, 'reasons', ${reason} WHERE ${stillFrom}`,
      )
    }
  }

  /**
   * Writes the reasons while the review is still in `from`, then settles it with one conditional
   * write: the reasons sit in a table of their own, so they can't share that write, and written
   * first, a process stopped between the two leaves a review still in `from`, never one settled
   * with no reasons. Reasons on a review still pending mean nothing; the mover's stand.
   */
  async function settleFrom(id: ItemId, from: ReviewStatus, decision: ReviewDecision) {
    const stored = toStoredId(id)
    if (stored === null) return false
    if (decision.reasons.length > 0) await writeReasons(stored, from, decision.reasons)
    const moved = await moveReview(req, id, from, {
      status: decision.status,
      decidedAt: decision.at,
    })
    return moved !== null
  }

  return {
    async pending(limit) {
      const most = Math.max(0, Math.floor(limit))
      if (most === 0) return []
      const { docs } = await req.payload.find({
        collection: REVIEWS,
        where: { status: { equals: 'pending' } },
        sort: ['attempts', 'reviewedAt', 'id'],
        limit: most,
        pagination: false,
        depth: 0,
        overrideAccess: true,
        req,
      })
      return docs.map(toPendingReview)
    },

    decide: (id, decision) => settleFrom(id, 'pending', decision),

    async claim(id, at) {
      return (await moveReview(req, id, 'pending', { status: 'publishing', decidedAt: at })) !== null
    },

    settleClaim: (id, decision) => settleFrom(id, 'publishing', decision),

    async release(id) {
      await moveReview(req, id, 'publishing', { status: 'pending', decidedAt: null })
    },

    // One conditional write: Payload's update would write back the status it found, undoing a
    // claim landing in between
    async retried(id) {
      const stored = toStoredId(id)
      if (stored === null) return
      const { db, table } = sqliteTable(req.payload, REVIEWS_TABLE)
      await db
        .update(table)
        .set({ attempts: sql`coalesce(${table.attempts}, 0) + 1` })
        .where(and(eq(table.id, stored), eq(table.status, 'pending')))
    },

    async claimedBefore(at) {
      const { docs } = await req.payload.find({
        collection: REVIEWS,
        where: { and: [{ status: { equals: 'publishing' } }, { decidedAt: { less_than: at } }] },
        sort: ['decidedAt', 'id'],
        pagination: false,
        depth: 0,
        overrideAccess: true,
        req,
      })
      return docs.map(toPendingReview)
    },

    // A claimed review counts: its item may already be live, whatever settling it does next
    async publishedSince(at) {
      const { totalDocs } = await req.payload.count({
        collection: REVIEWS,
        where: {
          and: [
            { status: { in: ['published', 'publishing'] } },
            { decidedAt: { greater_than_equal: at } },
          ],
        },
        overrideAccess: true,
        req,
      })
      return totalDocs
    },
  }
}
