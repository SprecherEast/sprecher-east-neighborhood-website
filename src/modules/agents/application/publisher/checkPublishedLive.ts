import type { ItemId } from '@/platform/lib'

import { PUBLISHER_HOLD } from '../../domain/autoPublish'
import {
  type LiveCheck,
  LIVE_CHECK_LIMITS,
  liveCheckDueBefore,
  liveCheckOutcome,
  liveVersionOf,
  takenBackLiveDecision,
  takenBackReasonsOf,
} from '../../domain/liveCheck'
import type { LiveCheckPass, PublishedReview } from '../../domain/publisherPorts'
import { deskOf, type Item, type PublisherStores } from './publisherStores'
import { linksOfItem, livePageOf, siteLinksOf } from './siteLinks'

/** What checking one published item came to: its review's live check, or wait for a later pass. */
type Checked = 'lands' | 'takenBack' | 'skipped' | 'waiting'

/** The pass's name for each outcome the review log keeps. */
const CHECKED: Record<LiveCheck, Checked> = {
  lands: 'lands',
  'taken-back': 'takenBack',
  skipped: 'skipped',
}

/** Records the outcome on the review; one another runner recorded first counts as skipped here. */
async function settle(
  stores: PublisherStores,
  review: PublishedReview,
  outcome: LiveCheck,
  now: Date,
  reasons: readonly string[] = [],
): Promise<Checked> {
  const at = now.toISOString()
  const settled = await stores.reviews.settleLiveCheck(review.id, { outcome, reasons, at })
  return settled ? CHECKED[outcome] : 'skipped'
}

/**
 * Every reason to take the item back now, or a retry: its own page on the site and every link it
 * shows (its text's, its registration link and its source link, a link to the site asked at the
 * site's public address), asked through the same guarded check as before publishing. The page is
 * asked on its own, so it never counts toward the item's cap of links.
 */
async function reasonsNow(
  stores: PublisherStores,
  review: PublishedReview,
  item: Item,
  lastTry: boolean,
) {
  const links = linksOfItem(item)
  const site = await siteLinksOf(stores, links)
  const page = await livePageOf(stores.site, review.collection, review.item)
  const urls = [...links.web, ...site.addresses]
  const landings = [
    ...(page === null ? [] : await stores.links.check([page])),
    ...(urls.length > 0 ? await stores.links.check(urls) : []),
  ]
  const outcome = liveCheckOutcome({ page, links: urls }, landings, lastTry)
  const fixed = [
    ...(links.neither.length > 0 ? [PUBLISHER_HOLD.notAnAddress] : []),
    ...site.holds,
    ...outcome.takeBack,
  ]
  return { reasons: [...new Set(fixed)], retry: outcome.retry }
}

/**
 * Checks one item the publisher published: only while the version live is the one its publish
 * wrote; a take-back that saved before its review recorded it is recorded now. The item is read
 * again right before it is taken back, so a save landing while its links were asked is left alone.
 */
async function checkOne(
  stores: PublisherStores,
  review: PublishedReview,
  now: Date,
): Promise<Checked> {
  const desk = deskOf(stores, review)
  const lastTry = review.liveCheckTries + 1 >= LIVE_CHECK_LIMITS.tries
  const item = await desk.read(review.item)
  if (!item) return settle(stores, review, 'skipped', now)
  const whose = liveVersionOf(item.state, review)
  if (whose === 'taken-back') {
    const reasons = takenBackReasonsOf(item.state.publishDecision, review)
    return settle(stores, review, 'taken-back', now, reasons)
  }
  if (whose === 'unknown') return lastTry ? settle(stores, review, 'skipped', now) : 'waiting'
  if (whose === 'not-ours') return settle(stores, review, 'skipped', now)

  const { reasons, retry } = await reasonsNow(stores, review, item, lastTry)
  if (reasons.length === 0) return retry ? 'waiting' : settle(stores, review, 'lands', now)

  const again = await desk.read(review.item)
  if (!again || liveVersionOf(again.state, review) !== 'ours') {
    return settle(stores, review, 'skipped', now)
  }
  const decision = takenBackLiveDecision(review, reasons, now)
  const answer = await desk.takeBack(review.item, { decision })
  if (answer.status !== 'saved') return 'waiting'
  return settle(stores, review, 'taken-back', now, reasons)
}

/**
 * One pass of the live check (#1977, decision 0031): the published reviews whose item has been
 * live at least `LIVE_CHECK_LIMITS.afterMs`, a few a pass, those tried least first, each checked
 * once (`checkOne`): its links landing records it, one that no longer lands takes the item back to
 * the review queue with a fixed line, and a "not now" failure, a check or store that failed, or a
 * take-back that didn't save leaves it for a later pass, counted as a try, until the last try
 * decides. It never publishes and reads no switch: the Admin switch stops publishing, and a check
 * that can only take an item back runs whatever it says.
 */
export async function checkPublishedLive(
  stores: PublisherStores,
  now: Date,
): Promise<LiveCheckPass> {
  const pass: Record<Checked, ItemId[]> = { lands: [], takenBack: [], waiting: [], skipped: [] }
  const due = await stores.reviews.dueForLiveCheck(
    liveCheckDueBefore(now),
    LIVE_CHECK_LIMITS.perPass,
  )
  for (const review of due) {
    let checked: Checked
    try {
      checked = await checkOne(stores, review, now)
    } catch {
      // A store or check that failed decides nothing: the item waits for a later pass
      checked = 'waiting'
    }
    if (checked === 'waiting') {
      await stores.reviews.liveCheckRetried(review.id).catch(() => undefined)
    }
    pass[checked].push(review.id)
  }
  return pass
}
