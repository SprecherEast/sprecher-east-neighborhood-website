import type {
  CategoryStore,
  EventChanges,
  EventDraft,
  PostChanges,
  PostDraft,
  ReviewDesk,
  ReviewedItem,
} from '@/platform/lib'

import { heldDecision } from '../../domain/autoPublish'
import type { AgentAccounts, LinkCheck, PublishRuleSettingsStore, RunLog } from '../../domain/ports'
import type {
  ApprovedPictures,
  PendingReview,
  ReviewDecisions,
  ReviewerClients,
  SiteDocuments,
} from '../../domain/publisherPorts'

/*
 * What the publisher's steps share (#1976): the stores of one pass, the item as it reads it, and
 * the one way it keeps an item a draft for good (`hold`).
 */

/**
 * A review desk as the publisher reaches it: read, write Markdown, publish, confirm, save a line,
 * and take back an item its live check failed (#1977).
 */
type PublisherDesk<Draft, Changes> = Pick<
  ReviewDesk<Draft, Changes>,
  'read' | 'markdownOf' | 'publish' | 'confirmLive' | 'saveDraft' | 'takeBack'
>

/** A draft as the publisher reads it, whichever collection it is in. */
export type Draft = PostDraft & Partial<EventDraft>
export type Item = ReviewedItem<Draft>

/** The stores of one pass, each only as far as the publisher needs it. */
export type PublisherStores = {
  settings: PublishRuleSettingsStore
  reviews: ReviewDecisions
  reviewers: ReviewerClients
  accounts: Pick<AgentAccounts, 'isAgent'>
  desks: {
    posts: PublisherDesk<PostDraft, PostChanges>
    events: PublisherDesk<EventDraft, EventChanges>
  }
  runLog: Pick<RunLog, 'ownerOf'>
  categories: Pick<CategoryStore, 'findByIds'>
  pictures: ApprovedPictures
  site: SiteDocuments
  links: LinkCheck
}

/** The time of a pass, and the site's own day then (`YYYY-MM-DD`), both read at the edge. */
export type PublisherClock = { now: Date; today: string }

/**
 * What one review came to; `liveUnreviewed` keeps its claim (the item is live, what went live not
 * confirmed), and `stopped` leaves it pending, untried, and ends the pass (switch off).
 */
export type Settled = 'published' | 'held' | 'waiting' | 'liveUnreviewed' | 'stopped'

/** The review desk of the review's collection, as the publisher reaches either. */
export const deskOf = (
  stores: PublisherStores,
  review: PendingReview,
): PublisherDesk<Draft, PostChanges> => stores.desks[review.collection]

/**
 * Keeps the item a draft for good: settles the review as held with every reason (a pending review,
 * or one this pass `claimed`), then records one line on the item. The review is settled first, so
 * a second pass never writes the line again; a save the desk refuses (a live item) leaves the
 * reasons on the review alone.
 */
export async function hold(
  stores: PublisherStores,
  review: PendingReview,
  reasons: readonly string[],
  now: Date,
  { itemStored = true, claimed = false } = {},
): Promise<Settled> {
  const decided = { status: 'held' as const, reasons, at: now.toISOString() }
  const settled = claimed
    ? await stores.reviews.settleClaim(review.id, decided)
    : await stores.reviews.decide(review.id, decided)
  if (!settled) return 'waiting'
  if (!itemStored) return 'held'
  const decision = heldDecision(review, reasons, now)
  // The review keeps the reasons whatever the save does: the line is for staff reading the item
  await Promise.resolve()
    .then(() => deskOf(stores, review).saveDraft(review.item, {}, { decision, versionOnly: false }))
    .catch(() => undefined)
  return 'held'
}
