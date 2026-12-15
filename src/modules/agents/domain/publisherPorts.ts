import type { ItemId } from '@/platform/lib'

import type { OAuthClient } from './oauth/types'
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
}

/** The OAuth clients acting as an agent account, as stored now, read past access. */
export type ReviewerClients = { clientsActingAs(account: ItemId): Promise<OAuthClient[]> }

/**
 * The site itself, as the publisher asks its links: the public address visitors reach it at, and
 * the path a published document of it is served at (`documentHref`), `null` when no document of a
 * kind a link can name has that id, or it is not published.
 */
export type SiteDocuments = {
  origin: string
  publishedPath(collection: string, id: ItemId): Promise<string | null>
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

/** The publisher's one flow, bound to one request's stores and the clock by `cms.ts`. */
export type PublisherFlows = { publishReviewedDrafts(): Promise<PublisherPass> }
