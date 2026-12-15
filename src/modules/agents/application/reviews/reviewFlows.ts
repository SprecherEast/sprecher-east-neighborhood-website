import type { Caller } from '../../domain/caller'
import type { ReviewFlows } from '../../domain/reviewPorts'
import { findReviewQueue, type QueueStores } from './findReviewQueue'
import { type RecordStores, recordReview } from './recordReview'

/** The caller, only when it holds `review`; any other reads and records nothing. */
const asReviewer = (caller: Caller | null): Caller | null =>
  caller?.scopes.includes('review') ? caller : null

/**
 * The flows the reviewer's two tools ask of the core (#2044), bound to one request's stores: the
 * review desks' reads, the run log and the review log. A caller without `review` is treated as no
 * caller, so it reads an empty queue and records nothing, whatever reaches the flows; the tools and
 * the MCP address check the scope before. `cms.ts` binds them, with the clock; the use cases'
 * tests run them on fakes (#2043).
 */
export const reviewFlows = (stores: QueueStores & RecordStores, now: () => Date): ReviewFlows => ({
  findReviewQueue: (caller, limit) => findReviewQueue(stores, asReviewer(caller), limit),
  recordReview: (caller, input) => recordReview(stores, asReviewer(caller), input, now()),
})
