import type { ItemId } from '@/platform/lib'

import { type PublisherDecisionEntry, reportEntry } from '../../domain/publisherReport'
import type { PublisherStores } from './publisherStores'
import { livePageOf } from './siteLinks'

/**
 * What the site's publisher decided of the items the run `filingRun` filed, for that run's report
 * (#1977, decision 0031): each one it published, with the address it is live at now (none once it
 * is no longer published), held, or took back after its live check, oldest first, in fixed words.
 * It reads the review log and the site's own documents alone.
 */
export async function decisionsOfRun(
  stores: Pick<PublisherStores, 'reviews' | 'site'>,
  filingRun: ItemId,
): Promise<PublisherDecisionEntry[]> {
  const settled = await stores.reviews.settledOfRun(filingRun)
  return Promise.all(
    settled.map(async (review) => {
      const live = review.status === 'published' && review.liveCheck !== 'taken-back'
      const address = live ? await livePageOf(stores.site, review.collection, review.item) : null
      return reportEntry(review, address)
    }),
  )
}
