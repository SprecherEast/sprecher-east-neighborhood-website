import type { ItemId } from '@/platform/lib'

import type { LiveCheck } from './liveCheck'
import type { OAuthClient } from './oauth/types'
import type { PublisherDecisionEntry } from './publisherReport'
import type { SUGGESTION_COLLECTIONS } from './suggestion'

/*
 * The site's publisher (#1976, decision 0030): a server job, run for no agent, that publishes a
 * waiting draft only once a separate review of its current version exists and every rule holds
 * (`domain/autoPublish.ts`). It reads the reviews, the reviewer's connection, the item through its
 * area's review desk, the approved pictures and the links, each through its own port.
 */

/**
 * A review waiting for the publisher, as stored: its judgment as kept, for the publisher to read
 * again strictly, and its reviewer, `null` when that account is gone.
 */
export type PendingReview = {
  id: ItemId
  collection: (typeof SUGGESTION_COLLECTIONS)[number]
  item: ItemId
  title: string
  version: string
  judgment: unknown
  reviewer: ItemId | null
  /** When it was recorded, as an ISO date. */
  at: string
}

/** What the publisher decided on a review, and every reason it held one, at its time. */
export type ReviewDecision = {
  status: 'published' | 'held'
  reasons: readonly string[]
  at: string
}

/**
 * A review the publisher settled as published, with when (an ISO date) and how often its live
 * check had to wait (#1977).
 */
export type PublishedReview = PendingReview & { publishedAt: string; liveCheckTries: number }

/** What the live check came to on a published review, every reason it took the item back, its time. */
export type LiveCheckDecision = {
  outcome: LiveCheck
  reasons: readonly string[]
  at: string
}

/**
 * A review the publisher settled, published or held, as the report of the run that filed its item
 * reads it (#1977): what it decided and why, when, and what the live check came to.
 */
export type SettledReview = Pick<PendingReview, 'id' | 'collection' | 'item' | 'title'> & {
  status: 'published' | 'held'
  reasons: string[]
  decidedAt: string
  liveCheck: LiveCheck | null
  liveCheckedAt: string | null
}

/**
 * The review log as the publisher reads and settles it, as the server: no API write reaches it.
 * Every change of status is one conditional write that lands only on a review in the status it
 * expects, so of two runners only one moves it: a review is held once, or claimed once and then
 * published or held once.
 */
export type ReviewDecisions = {
  /** At most `limit` pending reviews, the fewest tries first, then the oldest. */
  pending(limit: number): Promise<PendingReview[]>
  /** Settles a pending review; `false` when it was no longer pending, and nothing changed. */
  decide(id: ItemId, decision: ReviewDecision): Promise<boolean>
  /**
   * Claims a pending review to publish it, as of `at`; `false` when it was no longer pending (another
   * runner has it, or it was settled), and nothing changed.
   */
  claim(id: ItemId, at: string): Promise<boolean>
  /** Settles a review this runner claimed; `false` when it was not claimed, and nothing changed. */
  settleClaim(id: ItemId, decision: ReviewDecision): Promise<boolean>
  /** Gives a claimed review back as pending, when its publish failed; anything else is left as it is. */
  release(id: ItemId): Promise<void>
  /** Counts one more try on a pending review that has to wait for a later pass. */
  retried(id: ItemId): Promise<void>
  /** How many reviews were published, or claimed to be, at or after `at` (an ISO date). */
  publishedSince(at: string): Promise<number>
  /** The reviews still claimed since before `at` (an ISO date): left by a pass that stopped. */
  claimedBefore(at: string): Promise<PendingReview[]>
  /**
   * At most `limit` published reviews whose live check is still to come, published at or before
   * `before` (an ISO date): those tried least first, then the oldest (#1977).
   */
  dueForLiveCheck(before: string, limit: number): Promise<PublishedReview[]>
  /**
   * Records the live check on a published review whose check is still to come, its reasons with it;
   * `false` when it was checked already, or is no published review, and nothing changed.
   */
  settleLiveCheck(id: ItemId, decision: LiveCheckDecision): Promise<boolean>
  /** Counts one more try on a published review whose live check has to wait for a later pass. */
  liveCheckRetried(id: ItemId): Promise<void>
  /** The reviews of the items the run `filingRun` filed that the publisher settled, published or held. */
  settledOfRun(filingRun: ItemId): Promise<SettledReview[]>
}

/** The OAuth clients acting as an agent account, as stored now, read past access. */
export type ReviewerClients = { clientsActingAs(account: ItemId): Promise<OAuthClient[]> }

/**
 * The site itself, as the publisher asks its links: the public address visitors reach it at, and
 * the path a published document of it is served at (`documentHref`), `null` when no document of a
 * kind a link can name has that id, or it is not published. `itemPath` is the path an item of an
 * agent's suggestion collection is live at, events included, which no link can name (#1977).
 */
export type SiteDocuments = {
  origin: string
  publishedPath(collection: string, id: ItemId): Promise<string | null>
  itemPath(collection: PendingReview['collection'], id: ItemId): Promise<string | null>
}

/** Whether a media item shows a picture of the approved library, its file unchanged (`mediaFor`). */
export type ApprovedPictures = { isApproved(media: ItemId): Promise<boolean> }

/**
 * What one pass did, by review id: published, held for good, or left pending for a later pass (a
 * link that timed out, a check or store that failed), and the claims a stopped pass left behind
 * that it settled or gave back first. `liveUnreviewed` are the claims kept because their item went
 * live and the desk could neither confirm the reviewed version is the one live nor take it back:
 * an error for staff, tried again once the claim is old enough to recover. `stopped` says why a
 * pass looked at nothing: the switch is off, or the day's share is published.
 */
export type PublisherPass = {
  published: ItemId[]
  held: ItemId[]
  waiting: ItemId[]
  recovered: ItemId[]
  liveUnreviewed: ItemId[]
  stopped: 'switch-off' | 'daily-limit' | null
}

/**
 * What one pass of live checks did, by review id (#1977): the items whose page and links landed,
 * those taken back, those left for a later pass (a "not now" failure, a check or store that failed,
 * a take-back that didn't save) and those skipped, no longer live as the publisher put them or
 * published more than a day before. By the last try, three more are for staff: `unreachable`, the
 * site's own page or links could not be confirmed (the item stays live); `notTakenBack`, the site would not
 * save the take-back; and `unchecked`, the item could not be read, recorded as skipped.
 */
export type LiveCheckPass = {
  lands: ItemId[]
  takenBack: ItemId[]
  waiting: ItemId[]
  skipped: ItemId[]
  unreachable: ItemId[]
  notTakenBack: ItemId[]
  unchecked: ItemId[]
}

/**
 * The publisher's flows, bound to one request's stores and the clock by `cms.ts`: a pass over the
 * pending reviews, and one over the published items due their live check.
 */
export type PublisherFlows = {
  publishReviewedDrafts(): Promise<PublisherPass>
  checkPublishedLive(): Promise<LiveCheckPass>
}

/**
 * What the publisher decided of the items one run filed, for that run's report (#1977): bound by
 * `cms.ts` to the review log and the site's own documents alone.
 */
export type PublisherReportFlows = {
  decisionsOfRun(filingRun: ItemId): Promise<PublisherDecisionEntry[]>
}
