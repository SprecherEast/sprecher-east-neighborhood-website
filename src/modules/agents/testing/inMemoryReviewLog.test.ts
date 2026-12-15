import { inMemoryReviewLog } from './inMemoryReviewLog'
import { describeReviewLogContract } from './reviewLogContract'

/** The in-memory fake against the review log's storage contract. */
describeReviewLogContract('the in-memory fake', async () => {
  const reviews = inMemoryReviewLog()
  return {
    reviews,
    decisions: reviews,
    reviewer: '11',
    filingRun: '1',
    items: ['7', '8'],
    statusOf: async (id) => {
      const review = reviews.reviews.find((each) => each.id === id)
      if (!review) throw new Error(`No review ${id}`)
      return { status: review.status, decidedAt: review.decidedAt }
    },
    reasonsOf: async (id) => reviews.reviews.find((each) => each.id === id)?.reasons ?? [],
  }
})
