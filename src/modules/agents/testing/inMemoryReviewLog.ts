import type { ItemId } from '@/platform/lib'

import type { ReviewLog, StoredReview } from '../domain/ports'
import type { PendingReview, ReviewDecisions } from '../domain/publisherPorts'

/** A review as the fake keeps it, with when it was settled, why, and how often it was tried. */
export type FakeReview = StoredReview & {
  decidedAt: string | null
  reasons: string[]
  attempts: number
}

/**
 * The review log in memory, held to the same contract as the Payload store
 * (`testing/reviewLogContract.ts`), for the use cases' tests: the reviewer's side and the
 * publisher's (#1976). `reviews` is what it keeps, oldest first; ids are numbers as text, in the
 * order they were stored.
 */
export function inMemoryReviewLog(): ReviewLog & ReviewDecisions & { reviews: FakeReview[] } {
  const reviews: FakeReview[] = []
  const pending = (collection: string, item: ItemId) =>
    reviews.filter(
      (review) =>
        review.collection === collection && review.item === item && review.status === 'pending',
    )
  const inStatus = (id: ItemId, status: FakeReview['status']) =>
    reviews.find((review) => review.id === id && review.status === status)
  const pendingById = (id: ItemId) => inStatus(id, 'pending')
  const asPending = ({
    id,
    collection,
    item,
    title,
    version,
    judgment,
    reviewer,
    at,
  }: FakeReview) =>
    ({ id, collection, item, title, version, judgment, reviewer, at }) satisfies PendingReview
  return {
    reviews,
    async record(review) {
      const id = String(reviews.length + 1)
      for (const earlier of pending(review.collection, review.item)) {
        earlier.status = 'superseded'
        earlier.decidedAt = review.at
      }
      reviews.push({ ...review, id, status: 'pending', decidedAt: null, reasons: [], attempts: 0 })
      return id
    },
    async pendingOf({ collection, item }) {
      const found = pending(collection, item).at(-1)
      if (!found) return null
      const { decidedAt: _, reasons: __, attempts: ___, ...stored } = found
      return stored
    },
    async pending(limit) {
      return reviews
        .filter((review) => review.status === 'pending')
        .sort((a, b) => a.attempts - b.attempts || a.at.localeCompare(b.at))
        .slice(0, Math.max(0, Math.floor(limit)))
        .map(asPending)
    },
    async claimedBefore(at) {
      return reviews
        .filter((review) => review.status === 'publishing' && (review.decidedAt ?? '') < at)
        .map(asPending)
    },
    async decide(id, { status, reasons, at }) {
      const review = pendingById(id)
      if (!review) return false
      Object.assign(review, { status, reasons: [...reasons], decidedAt: at })
      return true
    },
    async claim(id, at) {
      const review = pendingById(id)
      if (!review) return false
      Object.assign(review, { status: 'publishing', decidedAt: at })
      return true
    },
    async settleClaim(id, { status, reasons, at }) {
      const review = inStatus(id, 'publishing')
      if (!review) return false
      Object.assign(review, { status, reasons: [...reasons], decidedAt: at })
      return true
    },
    async release(id) {
      const review = inStatus(id, 'publishing')
      if (review) Object.assign(review, { status: 'pending', decidedAt: null })
    },
    async retried(id) {
      const review = pendingById(id)
      if (review) review.attempts += 1
    },
    async publishedSince(at) {
      return reviews.filter(
        (review) =>
          (review.status === 'published' || review.status === 'publishing') &&
          (review.decidedAt ?? '') >= at,
      ).length
    },
  }
}
