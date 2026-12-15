import type { PublisherFlows, PublisherReportFlows } from '../../domain/publisherPorts'
import { checkPublishedLive } from './checkPublishedLive'
import {
  type PublisherClock,
  publishReviewedDrafts,
  type PublisherStores,
} from './publishReviewedDrafts'
import { decisionsOfRun } from './publisherReport'

/**
 * The publisher's flows (#1976), its live check included (#1977), bound to one request's stores
 * and the clock: `cms.ts` binds it for the job, reading the time and the site's own day at the
 * edge; the use case's tests run it on fakes.
 */
export const publisherFlows = (
  stores: PublisherStores,
  clock: () => PublisherClock,
): PublisherFlows => ({
  publishReviewedDrafts: () => publishReviewedDrafts(stores, clock()),
  checkPublishedLive: () => checkPublishedLive(stores, clock().now),
})

/** What the publisher decided of a run's items (#1977), bound to one request's review log and site. */
export const publisherReportFlows = (
  stores: Pick<PublisherStores, 'reviews' | 'site'>,
): PublisherReportFlows => ({
  decisionsOfRun: (filingRun) => decisionsOfRun(stores, filingRun),
})
