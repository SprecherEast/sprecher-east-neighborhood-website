import type { PayloadRequest, Where } from 'payload'

import { relationId } from '@/platform/lib'
import type { AgentReview } from '@/payload-types'
import { toItemId, toStoredId } from '@/platform/payload/storedId'

import type { ReviewedRef, ReviewLog, StoredReview } from '../../domain/ports'
import { AGENT_REVIEWS as REVIEWS, readReviewJudgment } from '../../domain/review'

/*
 * The review log on Payload (#2043), for one request: written and read as the server, past access,
 * since no API write reaches the collection (`cms/agentReviews.ts`), and each query passes `req`,
 * so it runs inside the call that asked. With no transactions, a new review is stored first and
 * then supersedes the item's pending reviews stored before it (lower ids): of two recorded at once,
 * the one stored last stays pending. An id that names no stored item names nothing. No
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
