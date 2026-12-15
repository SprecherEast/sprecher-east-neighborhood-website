import { and, eq } from '@payloadcms/db-sqlite/drizzle'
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
 * then supersedes the item's pending reviews stored before it (lower ids): of two recorded at once,
 * the one stored last stays pending. An id that names no stored item names nothing. The publisher
 * reads and settles the pending ones through `payloadReviewDecisions` (#1976). No
 * `server-only` guard: `cms.ts` loads it through `data/adapter.ts` for `payload.config.ts`, which
 * the Payload command line loads outside Next.js.
 */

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
    await req.payload.update({
      collection: REVIEWS,
      where: {
        and: [...pendingOfItem(review, item), { id: { less_than: stored.id } }],
      },
      data: { status: 'superseded', decidedAt: review.at },
      depth: 0,
      overrideAccess: true,
      req,
    })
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
  const { db, table } = sqliteTable(req.payload, 'agent_reviews')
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
 * published or held once, and its reasons are written by the runner that moved it; a try counted;
 * and the reviews published or claimed since a moment, for the daily limit.
 */
export const payloadReviewDecisions = (req: PayloadRequest): ReviewDecisions => {
  /** Settles a review still in `from`, then writes its reasons, which only the mover reaches. */
  async function settleFrom(id: ItemId, from: ReviewStatus, decision: ReviewDecision) {
    const stored = await moveReview(req, id, from, {
      status: decision.status,
      decidedAt: decision.at,
    })
    if (stored === null) return false
    if (decision.reasons.length > 0) {
      await req.payload.update({
        collection: REVIEWS,
        id: stored,
        data: { reasons: [...decision.reasons] },
        depth: 0,
        overrideAccess: true,
        req,
      })
    }
    return true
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

    async retried(id) {
      const stored = toStoredId(id)
      if (stored === null) return
      const doc = await req.payload
        .findByID({ collection: REVIEWS, id: stored, depth: 0, overrideAccess: true, req })
        .catch(() => null)
      if (doc?.status !== 'pending') return
      await req.payload.update({
        collection: REVIEWS,
        id: stored,
        data: { attempts: (doc.attempts ?? 0) + 1 },
        depth: 0,
        overrideAccess: true,
        req,
      })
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
