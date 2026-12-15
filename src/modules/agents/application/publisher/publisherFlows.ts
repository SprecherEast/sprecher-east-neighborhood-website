import type { PublisherFlows } from '../../domain/publisherPorts'
import { checkPublishedLive } from './checkPublishedLive'
import {
  type PublisherClock,
  publishReviewedDrafts,
  type PublisherStores,
} from './publishReviewedDrafts'

/**
 * The publisher's flows (#1976), and its live check (#1977), bound to one request's stores and the clock: `cms.ts` binds it for
 * the job, reading the time and the site's own day at the edge; the use case's tests run it on
 * fakes.
 */
export const publisherFlows = (
  stores: PublisherStores,
  clock: () => PublisherClock,
): PublisherFlows => ({
  publishReviewedDrafts: () => publishReviewedDrafts(stores, clock()),
  checkPublishedLive: () => checkPublishedLive(stores, clock().now),
})
