import { inMemoryReviewLog } from './inMemoryReviewLog'
import { describeLiveCheckContract } from './liveCheckLogContract'
import { describeReviewLogContract, type ReviewLogFixture } from './reviewLogContract'

/** A fresh fake, as each contract's fixture. */
const fake = async (): Promise<ReviewLogFixture> => {
  const reviews = inMemoryReviewLog()
  return {
    reviews,
    decisions: reviews,
    reviewer: '11',
    filingRun: '1',
    otherRun: '2',
    items: ['7', '8'],
    statusOf: async (id) => {
      const review = reviews.reviews.find((each) => each.id === id)
      if (!review) throw new Error(`No review ${id}`)
      return { status: review.status, decidedAt: review.decidedAt }
    },
    reasonsOf: async (id) => reviews.reviews.find((each) => each.id === id)?.reasons ?? [],
  }
}

/** The in-memory fake against the review log's storage contracts. */
describeReviewLogContract('the in-memory fake', fake)
describeLiveCheckContract('the in-memory fake', fake)
