import type { PublisherFlows } from '../../domain/publisherPorts'
import {
  type PublisherClock,
  publishReviewedDrafts,
  type PublisherStores,
} from './publishReviewedDrafts'

/**
 * The publisher's flow (#1976), bound to one request's stores and the clock: `cms.ts` binds it for
 * the job, reading the time and the site's own day at the edge; the use case's tests run it on
 * fakes.
 */
export const publisherFlows = (
  stores: PublisherStores,
  clock: () => PublisherClock,
): PublisherFlows => ({
  publishReviewedDrafts: () => publishReviewedDrafts(stores, clock()),
})
