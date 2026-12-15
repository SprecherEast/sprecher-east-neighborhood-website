import type { ItemId } from '@/platform/lib'

import type { ReviewLog, StoredReview } from '../domain/ports'

/** A review as the fake keeps it, with when a later one replaced it. */
export type FakeReview = StoredReview & { decidedAt: string | null }

/**
 * The review log in memory, held to the same contract as the Payload store
 * (`testing/reviewLogContract.ts`), for the use cases' tests. `reviews` is what it keeps, oldest
 * first; ids are numbers as text, in the order they were stored.
 */
export function inMemoryReviewLog(): ReviewLog & { reviews: FakeReview[] } {
  const reviews: FakeReview[] = []
  const pending = (collection: string, item: ItemId) =>
    reviews.filter(
      (review) =>
        review.collection === collection && review.item === item && review.status === 'pending',
    )
  return {
    reviews,
    async record(review) {
      const id = String(reviews.length + 1)
      for (const earlier of pending(review.collection, review.item)) {
        earlier.status = 'superseded'
        earlier.decidedAt = review.at
      }
      reviews.push({ ...review, id, status: 'pending', decidedAt: null })
      return id
    },
    async pendingOf({ collection, item }) {
      const found = pending(collection, item).at(-1)
      if (!found) return null
      const { decidedAt: _, ...stored } = found
      return stored
    },
  }
}
