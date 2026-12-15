import type { ItemId } from '@/platform/lib'

import type { ReviewDecisions, SiteDocuments } from '../../domain/publisherPorts'
import { type PublisherDecisionEntry, reportEntry } from '../../domain/publisherReport'
import { livePageOf } from './siteLinks'

/** What a run's report reads: the review log's settled reviews of a run, and the site, alone. */
export type ReportStores = {
  reviews: Pick<ReviewDecisions, 'settledOfRun'>
  site: SiteDocuments
}

/**
 * What the site's publisher decided of the items the run `filingRun` filed, for that run's report
 * (#1977, decision 0031): each one it published, with the address it is live at now (none once it
 * is no longer published), held, or took back after its live check, oldest first, in fixed words.
 * It reads the review log and the site's own documents alone.
 */
export async function decisionsOfRun(
  stores: ReportStores,
  filingRun: ItemId,
): Promise<PublisherDecisionEntry[]> {
  const settled = await stores.reviews.settledOfRun(filingRun)
  return Promise.all(
    settled.map(async (review) => {
      const live = review.status === 'published' && review.liveCheck !== 'taken-back'
      const page = live ? await livePageOf(stores.site, review.collection, review.item) : null
      return reportEntry(review, typeof page === 'object' && page !== null ? page.address : null)
    }),
  )
}
