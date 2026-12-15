import type {
  CategoryStore,
  EventChanges,
  EventDraft,
  ItemId,
  PostChanges,
  PostDraft,
  ReviewDesk,
  ReviewedItem,
} from '@/platform/lib'

import {
  carriesPublishedLine,
  claimsLeftBefore,
  dailyLimitReached,
  dayBefore,
  heldDecision,
  isTooOld,
  leadTimeHolds,
  linkOutcome,
  linksOf,
  pictureHolds,
  PUBLISHER_HOLD,
  PUBLISHER_LIMITS,
  PUBLISHER_SCOPES,
  publishedDecision,
  reviewerMayReview,
} from '../../domain/autoPublish'
import { wasEverLive } from '../../domain/draftPictures'
import { markerLinesIn } from '../../domain/pictures'
import type {
  AgentAccounts,
  LinkCheck,
  PublishRuleSettings,
  PublishRuleSettingsStore,
  RunLog,
} from '../../domain/ports'
import type {
  ApprovedPictures,
  PendingReview,
  PublisherPass,
  ReviewDecisions,
  ReviewerClients,
} from '../../domain/publisherPorts'
import { canPublish } from '../../domain/publishOnRequest'
import { decidePublish, HOLD } from '../../domain/publishRule'
import { readReviewJudgment } from '../../domain/review'
import { filedByAnother } from '../reviews/separation'

/** A review desk as the publisher reaches it: read, write Markdown, publish, and save a line. */
type PublisherDesk<Draft, Changes> = Pick<
  ReviewDesk<Draft, Changes>,
  'read' | 'markdownOf' | 'publish' | 'saveDraft'
>

/** A draft as the publisher reads it, whichever collection it is in. */
type Draft = PostDraft & Partial<EventDraft>
type Item = ReviewedItem<Draft>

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
  links: LinkCheck
}

/** The time of a pass, and the site's own day then (`YYYY-MM-DD`), both read at the edge. */
export type PublisherClock = { now: Date; today: string }

/** What the judgment says, of the publish rule's reasons; the rest are the item's kind and source. */
const JUDGMENT_HOLDS: ReadonlySet<string> = new Set([
  HOLD.unreadable,
  HOLD.definition,
  HOLD.notRoutine,
  HOLD.stage,
  HOLD.topic,
  HOLD.flag,
])

/** What one review came to; `stopped` leaves it pending, untried, and ends the pass (switch off). */
type Settled = 'published' | 'held' | 'waiting' | 'stopped'

/** Every address the item links to: its text's, its registration link and its source link. */
const linksOfItem = ({ draft, provenance }: Item) =>
  linksOf(draft.body, draft.registrationUrl, provenance.sourceUrl)

/** Whether the review's account may still review: an agent, with every client of it on and holding `review`. */
async function reviewerStillReviews(stores: PublisherStores, review: PendingReview, now: Date) {
  const { reviewer } = review
  if (reviewer === null || !(await stores.accounts.isAgent(reviewer))) return false
  return reviewerMayReview(await stores.reviewers.clientsActingAs(reviewer), reviewer, now)
}

/** The item's category slugs, or none when one of its categories can't be read (so it holds). */
async function categorySlugs(stores: PublisherStores, ids: readonly ItemId[]): Promise<string[]> {
  const found = await stores.categories.findByIds(ids)
  return found.length === new Set(ids).size ? found.map((category) => category.slug) : []
}

/**
 * Every reason, but the review's age and the links, to keep the item a draft, in the order of the
 * checks: the reviewer's connection; a review of the current version; a complete judgment of the four stages that the publish rule finds
 * routine; a reviewer separate from the filer; a new suggestion, filed by a run, never live; the
 * publish rule's kind, categories and source; the pictures; an event's lead time; a text that
 * reads as Markdown; and every link either a web address or a path on the site. None of them reads
 * the item's text for its meaning.
 */
async function localHolds(
  stores: PublisherStores,
  review: PendingReview,
  item: Item,
  settings: PublishRuleSettings,
  { now, today }: PublisherClock,
): Promise<string[]> {
  const { draft, state, provenance } = item
  const why: string[] = []
  if (!(await reviewerStillReviews(stores, review, now))) why.push(PUBLISHER_HOLD.reviewer)

  if (state.latestVersion === null || state.latestVersion !== review.version) {
    why.push(PUBLISHER_HOLD.stale)
  }

  if (readReviewJudgment(review.judgment) === null) why.push(PUBLISHER_HOLD.notReviewed)
  const rule = decidePublish({
    scopes: PUBLISHER_SCOPES,
    switchOn: settings.switchOn,
    // Whether it is new is the publisher's own check below, with its own reasons
    isNew: true,
    collection: review.collection,
    categories: await categorySlugs(stores, draft.categoryIds),
    allowedCategories: settings.categories,
    sourceName: provenance.sourceName,
    sourceUrl: provenance.sourceUrl,
    externalId: provenance.externalId,
    judgment: review.judgment,
  })
  why.push(...rule.reasons.filter((reason) => JUDGMENT_HOLDS.has(reason)))

  const separate =
    review.reviewer !== null &&
    (await filedByAnother(stores.runLog, { id: review.reviewer }, provenance.agentRunId))
  if (!separate) why.push(PUBLISHER_HOLD.sameAgent)

  if (!canPublish(state, review.title)) why.push(PUBLISHER_HOLD.notWaiting)
  if (provenance.agentRunId === null) why.push(PUBLISHER_HOLD.noRun)
  if (wasEverLive(state.publishDecision)) why.push(PUBLISHER_HOLD.wasLive)

  why.push(...rule.reasons.filter((reason) => !JUDGMENT_HOLDS.has(reason)))

  const coverApproved = draft.coverId !== null && (await stores.pictures.isApproved(draft.coverId))
  why.push(...pictureHolds(draft, coverApproved, markerLinesIn(draft.body).length))

  if (review.collection === 'events') why.push(...leadTimeHolds(draft.day, today))

  try {
    await stores.desks[review.collection].markdownOf(draft.body)
  } catch {
    why.push(PUBLISHER_HOLD.body)
  }
  if (linksOfItem(item).neither.length > 0) why.push(PUBLISHER_HOLD.notAnAddress)
  return why
}

/**
 * Keeps the item a draft for good: settles the review as held with every reason (a pending review,
 * or one this pass `claimed`), then records one line on the item. The review is settled first, so
 * a second pass never writes the line again; a save the desk refuses (a live item) leaves the
 * reasons on the review alone.
 */
async function hold(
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
  const desk: PublisherDesk<Draft, PostChanges> = stores.desks[review.collection]
  const decision = heldDecision(review, reasons, now)
  // The review keeps the reasons whatever the save does: the line is for staff reading the item
  await Promise.resolve()
    .then(() => desk.saveDraft(review.item, {}, { decision, versionOnly: false }))
    .catch(() => undefined)
  return 'held'
}

/** One pending review taken through every check, then published, held, or left for a later pass. */
async function settle(
  stores: PublisherStores,
  review: PendingReview,
  settings: PublishRuleSettings,
  clock: PublisherClock,
): Promise<Settled> {
  // First, before any store is read: a review too old is held whatever else would fail
  if (isTooOld(review.at, clock.now))
    return hold(stores, review, [PUBLISHER_HOLD.tooOld], clock.now)
  const desk: PublisherDesk<Draft, PostChanges> = stores.desks[review.collection]
  const item = await desk.read(review.item)
  if (!item) return hold(stores, review, [PUBLISHER_HOLD.gone], clock.now, { itemStored: false })

  const reasons = await localHolds(stores, review, item, settings, clock)
  if (reasons.length > 0) return hold(stores, review, reasons, clock.now)

  // The network last, once everything else holds; a check that fails is asked again later. A path
  // on the site is not asked: the site serves it
  const urls = linksOfItem(item).web
  const links = linkOutcome(urls, urls.length > 0 ? await stores.links.check(urls) : [])
  if (links.retry) return 'waiting'
  if (links.holds.length > 0) return hold(stores, review, links.holds, clock.now)

  // The links take time: the switch and the reviewer's access are read again right before
  if ((await stores.settings.read()).switchOn !== true) return 'stopped'
  if (!(await reviewerStillReviews(stores, review, clock.now))) {
    return hold(stores, review, [PUBLISHER_HOLD.reviewer], clock.now)
  }
  return publishClaimed(stores, review, desk, clock.now)
}

/**
 * Claims the review, so of two runners only one goes on, then publishes the version reviewed (a
 * save can land while the links are asked; the desk refuses any other version) and settles the
 * claim. A publish that throws gives the claim back, to be tried again; one that went through is
 * `published` whatever settling it does next, so it counts toward the day's share (a claim the store
 * keeps counts there too).
 */
async function publishClaimed(
  stores: PublisherStores,
  review: PendingReview,
  desk: PublisherDesk<Draft, PostChanges>,
  now: Date,
): Promise<Settled> {
  const at = now.toISOString()
  // Another runner has it, or it was settled since it was read: nothing more to do here
  if (!(await stores.reviews.claim(review.id, at))) return 'waiting'
  const how = { decision: publishedDecision(review, now), approve: true, version: review.version }
  const answer = await desk.publish(review.item, how).catch(async (error: unknown) => {
    await stores.reviews.release(review.id).catch(() => undefined)
    throw error
  })
  const claimed = { claimed: true }
  if (answer.status === 'stale') return hold(stores, review, [PUBLISHER_HOLD.stale], now, claimed)
  if (answer.status === 'refused') {
    return hold(stores, review, [PUBLISHER_HOLD.notSaved], now, claimed)
  }
  await stores.reviews
    .settleClaim(review.id, { status: 'published', reasons: [], at })
    .catch(() => false)
  return 'published'
}

/**
 * Settles or frees one claim a pass left behind when it stopped between claiming a review and
 * settling it: published when its item is live with this review's published line, held as stale
 * (or gone) when the item changed since the review or is no longer stored, and otherwise given
 * back as pending, for this pass to take through every check again. An item that can't be read
 * leaves the claim as it is, for a later pass.
 */
async function recoverClaim(stores: PublisherStores, review: PendingReview, now: Date) {
  const desk: PublisherDesk<Draft, PostChanges> = stores.desks[review.collection]
  const item = await desk.read(review.item)
  const claimed = { claimed: true }
  if (!item)
    return hold(stores, review, [PUBLISHER_HOLD.gone], now, { ...claimed, itemStored: false })
  const { state } = item
  if (state.liveStatus === 'published' && carriesPublishedLine(state.publishDecision, review)) {
    const at = now.toISOString()
    return stores.reviews.settleClaim(review.id, { status: 'published', reasons: [], at })
  }
  if (state.latestVersion !== review.version) {
    return hold(stores, review, [PUBLISHER_HOLD.stale], now, claimed)
  }
  return stores.reviews.release(review.id)
}

/** Every claim left behind by a pass that stopped, each settled or freed; the ids it reached. */
async function recoverClaims(stores: PublisherStores, now: Date): Promise<ItemId[]> {
  const recovered: ItemId[] = []
  for (const review of await stores.reviews.claimedBefore(claimsLeftBefore(now))) {
    try {
      await recoverClaim(stores, review, now)
      recovered.push(review.id)
    } catch {
      // Left as it is, for a later pass
    }
  }
  return recovered
}

/**
 * One pass of the site's publisher (#1976): with the Admin switch on and the day's share not yet
 * published, it takes a few pending reviews (the fewest tries first, then the oldest) and settles
 * each one: published through its area's review desk (as Publish in Admin, with the cache, search
 * and run log refreshed by the save), held for good with every reason, or left pending when only a
 * timeout, a failed check or a failed store stood in the way, until its review is too old. The
 * switch off, or the day's share reached, leaves every review pending and reads nothing more. The
 * switch and the reviewer's access are read again right before each publish: switched off in the
 * middle of a pass, it stops there and publishes nothing more. Before any review, a claim left by
 * a pass that stopped more than half an hour ago is settled or given back (`recoverClaim`).
 */
export async function publishReviewedDrafts(
  stores: PublisherStores,
  clock: PublisherClock,
): Promise<PublisherPass> {
  const pass: PublisherPass = { published: [], held: [], waiting: [], recovered: [], stopped: null }
  const settings = await stores.settings.read()
  if (settings.switchOn !== true) return { ...pass, stopped: 'switch-off' }
  pass.recovered = await recoverClaims(stores, clock.now)
  let published = await stores.reviews.publishedSince(dayBefore(clock.now))
  if (dailyLimitReached(published)) return { ...pass, stopped: 'daily-limit' }

  for (const review of await stores.reviews.pending(PUBLISHER_LIMITS.reviewsPerPass)) {
    if (dailyLimitReached(published)) return { ...pass, stopped: 'daily-limit' }
    let settled: Settled
    try {
      settled = await settle(stores, review, settings, clock)
    } catch {
      // A store or check that failed decides nothing: the review waits for a later pass
      settled = 'waiting'
    }
    if (settled === 'stopped') return { ...pass, stopped: 'switch-off' }
    pass[settled].push(review.id)
    if (settled === 'published') published += 1
    if (settled === 'waiting') await stores.reviews.retried(review.id).catch(() => undefined)
  }
  return pass
}
