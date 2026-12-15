import type { ItemId } from '@/platform/lib'

import {
  dailyLimitReached,
  dayBefore,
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
import type { PublishRuleSettings } from '../../domain/ports'
import type { PendingReview, PublisherPass } from '../../domain/publisherPorts'
import { canPublish } from '../../domain/publishOnRequest'
import { categoriesAllowed, decidePublish, HOLD } from '../../domain/publishRule'
import { readReviewJudgment } from '../../domain/review'
import { filedByAnother } from '../reviews/separation'
import {
  deskOf,
  hold,
  type Item,
  type PublisherClock,
  type PublisherStores,
  type Settled,
} from './publisherStores'
import { recoverClaims } from './recoverClaims'
import { siteLinksOf } from './siteLinks'

export type { PublisherClock, PublisherStores } from './publisherStores'

/** What the judgment says, of the publish rule's reasons; the rest are the item's kind and source. */
const JUDGMENT_HOLDS: ReadonlySet<string> = new Set([
  HOLD.unreadable,
  HOLD.definition,
  HOLD.notRoutine,
  HOLD.stage,
  HOLD.topic,
  HOLD.flag,
])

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
 * reads as Markdown; every link either a web address or a path on the site; and the links to the
 * site, read before (`siteHolds`). None of them reads the item's text for its meaning.
 */
async function localHolds(
  stores: PublisherStores,
  review: PendingReview,
  item: Item,
  settings: PublishRuleSettings,
  { now, today }: PublisherClock,
  siteHolds: readonly string[],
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
    await deskOf(stores, review).markdownOf(draft.body)
  } catch {
    why.push(PUBLISHER_HOLD.body)
  }
  if (linksOfItem(item).neither.length > 0) why.push(PUBLISHER_HOLD.notAnAddress)
  return [...why, ...siteHolds]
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
  const desk = deskOf(stores, review)
  const item = await desk.read(review.item)
  if (!item) return hold(stores, review, [PUBLISHER_HOLD.gone], clock.now, { itemStored: false })

  const site = await siteLinksOf(stores, linksOfItem(item))
  const reasons = await localHolds(stores, review, item, settings, clock, site.holds)
  if (reasons.length > 0) return hold(stores, review, reasons, clock.now)

  // The network last, once everything else holds; a check that fails is asked again later. A link
  // to the site is asked at the site's own public address, as any web address is
  const urls = [...linksOfItem(item).web, ...site.addresses]
  const links = linkOutcome(urls, urls.length > 0 ? await stores.links.check(urls) : [])
  if (links.retry) return 'waiting'
  if (links.holds.length > 0) return hold(stores, review, links.holds, clock.now)

  // The links take time: the switch, the categories listed and the reviewer's access are read
  // again right before
  const now = await stores.settings.read()
  if (now.switchOn !== true) return 'stopped'
  const categories = await categorySlugs(stores, item.draft.categoryIds)
  if (!categoriesAllowed(categories, now.categories)) {
    return hold(stores, review, [HOLD.category], clock.now)
  }
  if (!(await reviewerStillReviews(stores, review, clock.now))) {
    return hold(stores, review, [PUBLISHER_HOLD.reviewer], clock.now)
  }
  return publishClaimed(stores, review, desk, clock.now)
}

/**
 * Claims the review, so of two runners only one goes on, then publishes the version reviewed (a
 * save can land while the links are asked; the desk refuses any other version) and settles the
 * claim. A publish that throws gives the claim back, to be tried again: the desk throws only
 * before its write. One whose item went live without the desk confirming the reviewed version, or
 * taking it back, keeps its claim for recovery (`liveUnreviewed`). One that went through is
 * `published` whatever settling it does next; both count toward the day's share (a claim the
 * store keeps counts there too).
 */
async function publishClaimed(
  stores: PublisherStores,
  review: PendingReview,
  desk: ReturnType<typeof deskOf>,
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
  // Live, and neither confirmed nor taken back: the claim stays, for recovery to try again
  if (answer.status === 'liveUnreviewed') return 'liveUnreviewed'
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
 * One pass of the site's publisher (#1976): with the Admin switch on and the day's share not yet
 * published, it takes a few pending reviews (the fewest tries first, then the oldest) and settles
 * each one: published through its area's review desk (as Publish in Admin, with the cache, search
 * and run log refreshed by the save), held for good with every reason, or left pending when only a
 * timeout, a failed check or a failed store stood in the way, until its review is too old. The
 * switch off, or the day's share reached, leaves every review pending and reads nothing more. The
 * switch, the categories listed and the reviewer's access are read again right before each
 * publish: switched off in the middle of a pass, it stops there and publishes nothing more. Before
 * any review, a claim left by a pass that stopped more than half an hour ago is settled, given back
 * or, while its item is live and what went live is not confirmed, kept (`recoverClaim`).
 */
export async function publishReviewedDrafts(
  stores: PublisherStores,
  clock: PublisherClock,
): Promise<PublisherPass> {
  const pass: PublisherPass = {
    published: [],
    held: [],
    waiting: [],
    recovered: [],
    liveUnreviewed: [],
    stopped: null,
  }
  const settings = await stores.settings.read()
  if (settings.switchOn !== true) return { ...pass, stopped: 'switch-off' }
  const left = await recoverClaims(stores, clock.now)
  pass.recovered = left.recovered
  pass.liveUnreviewed = left.liveUnreviewed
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
    if (settled === 'published' || settled === 'liveUnreviewed') published += 1
    if (settled === 'waiting') await stores.reviews.retried(review.id).catch(() => undefined)
  }
  return pass
}
