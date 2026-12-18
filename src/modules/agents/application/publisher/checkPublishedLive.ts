import { PUBLISHER_HOLD, siteAddress } from '../../domain/autoPublish'
import {
  asksControl,
  controlPathOf,
  isPastLiveCheck,
  type LiveCheck,
  LIVE_CHECK_HOLD,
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
type Checked = keyof LiveCheckPass

/** The pass's name for each outcome the review log keeps. */
const CHECKED: Record<LiveCheck, Checked> = {
  lands: 'lands',
  'taken-back': 'takenBack',
  skipped: 'skipped',
  unreachable: 'unreachable',
  'not-taken-back': 'notTakenBack',
}

/** One review's check: the stores, the review, the time of the pass, and whether it is the last try. */
type Check = { stores: PublisherStores; review: PublishedReview; now: Date; lastTry: boolean }

/**
 * Records the outcome on the review, counted in the pass as `as` (its own name, unless told); one
 * another runner recorded first counts as skipped here.
 */
async function settle(
  { stores, review, now }: Check,
  outcome: LiveCheck,
  reasons: readonly string[] = [],
  as: Checked = CHECKED[outcome],
): Promise<Checked> {
  const at = now.toISOString()
  const settled = await stores.reviews.settleLiveCheck(review.id, { outcome, reasons, at })
  return settled ? as : 'skipped'
}

/**
 * A store that failed: a later pass asks again, and by the last try the review is recorded as
 * skipped, counted `unchecked`, for staff.
 */
const failed = (check: Check): Promise<Checked> | Checked =>
  check.lastTry ? settle(check, 'skipped', [], 'unchecked') : 'waiting'

/** The item as its desk reads it now, `undefined` when that read failed. */
const readNow = (check: Check) =>
  deskOf(check.stores, check.review)
    .read(check.review.item)
    .catch(() => undefined)

/**
 * What the live check found: its own page on the site, its links to the site and every other link
 * it shows (its text's, its registration link and its source link), asked through the same guarded
 * check as before publishing. The page is asked on its own, so it never counts toward the item's
 * cap of links; so is the collection's control page, on the last try, when the page answered with
 * a server error or a redirect (`asksControl`).
 */
async function findNow({ stores, review, lastTry }: Check, item: Item) {
  const links = linksOfItem(item)
  const site = await siteLinksOf(stores, links)
  const page = await livePageOf(stores.site, review.collection, review.item)
  const urls = [...site.web, ...site.addresses]
  const landings = [
    ...(typeof page === 'object' ? await stores.links.check([page.address]) : []),
    ...(urls.length > 0 ? await stores.links.check(urls) : []),
  ]
  const control = asksControl(page, landings, lastTry)
    ? siteAddress(stores.site.origin, controlPathOf(review.collection))
    : null
  if (control !== null) landings.push(...(await stores.links.check([control])))
  const found = liveCheckOutcome(
    { page, control, site: site.addresses, links: site.web },
    landings,
    lastTry,
  )
  const fixed = [
    ...(links.neither.length > 0 ? [PUBLISHER_HOLD.notAnAddress] : []),
    ...site.holds,
    ...found.takeBack,
  ]
  return { ...found, takeBack: [...new Set(fixed)] }
}

/**
 * Takes the item back for `reasons`, only while the version live is still the one the publisher's
 * publish wrote, read again now and named to the desk, so a staff save landing before the desk's
 * own read is left alone (`stale`); one landing between that read and its write is taken back with
 * it. A take-back that does not save waits, and by the last try is recorded as `not-taken-back`,
 * with its reasons, for staff.
 */
async function takeBackIfOurs(check: Check, reasons: readonly string[]): Promise<Checked> {
  const { review, now } = check
  const again = await readNow(check)
  if (again === undefined) return failed(check)
  if (!again || liveVersionOf(again.state, review) !== 'ours') return settle(check, 'skipped')
  const decision = takenBackLiveDecision(review, reasons, now)
  const version = again.state.latestVersion ?? undefined
  const answer = await deskOf(check.stores, review)
    .takeBack(review.item, { decision, version })
    .catch(() => ({ status: 'refused' as const }))
  if (answer.status === 'stale') return settle(check, 'skipped')
  if (answer.status === 'saved') return settle(check, 'taken-back', reasons)
  return check.lastTry ? settle(check, 'not-taken-back', reasons) : 'waiting'
}

/**
 * Checks one item the publisher published: only while the version live is the one its publish
 * wrote, and within a day of its publish; a take-back that saved before its review recorded it is
 * recorded now. Every path that waits ends by the last try: the site's own page or links that can't
 * be confirmed are recorded `unreachable` and the item stays live; a check that failed takes back the
 * publisher's own version (fail closed); a store that failed is recorded for staff (`failed`).
 */
async function checkOne(check: Check): Promise<Checked> {
  const { review, now, lastTry } = check
  if (isPastLiveCheck(review.publishedAt, now)) return settle(check, 'skipped')
  const item = await readNow(check)
  if (item === undefined) return failed(check)
  if (!item) return settle(check, 'skipped')
  const whose = liveVersionOf(item.state, review)
  if (whose === 'taken-back') {
    return settle(check, 'taken-back', takenBackReasonsOf(item.state.publishDecision, review))
  }
  if (whose === 'unknown') return failed(check)
  if (whose === 'not-ours') return settle(check, 'skipped')

  const found = await findNow(check, item).catch(() => null)
  if (found === null) return lastTry ? takeBackIfOurs(check, [LIVE_CHECK_HOLD.check]) : 'waiting'
  if (found.takeBack.length > 0) return takeBackIfOurs(check, found.takeBack)
  if (found.retry) return 'waiting'
  return settle(check, found.unreachable ? 'unreachable' : 'lands')
}

/**
 * One pass of the live check (#1977, decision 0031): the published reviews whose item has been
 * live at least `LIVE_CHECK_LIMITS.afterMs`, a few a pass, those tried least first, each checked
 * once (`checkOne`): its page and links landing records it, a link that no longer lands takes the
 * item back to the review queue with a fixed line, and a "not now" failure, a check or store that
 * failed, or a take-back that didn't save leaves it for a later pass, counted as a try, until the
 * last try decides. It never publishes and reads no switch: the Admin switch stops publishing, and a
 * check that can only take an item back runs whatever it says.
 */
export async function checkPublishedLive(
  stores: PublisherStores,
  now: Date,
): Promise<LiveCheckPass> {
  const pass: LiveCheckPass = {
    lands: [],
    takenBack: [],
    waiting: [],
    skipped: [],
    unreachable: [],
    notTakenBack: [],
    unchecked: [],
  }
  const due = await stores.reviews.dueForLiveCheck(
    liveCheckDueBefore(now),
    LIVE_CHECK_LIMITS.perPass,
  )
  for (const review of due) {
    const lastTry = review.liveCheckTries + 1 >= LIVE_CHECK_LIMITS.tries
    let checked: Checked
    try {
      checked = await checkOne({ stores, review, now, lastTry })
    } catch {
      // Recording the outcome failed: the review log decides nothing, the item waits for a later pass
      checked = 'waiting'
    }
    if (checked === 'waiting') {
      await stores.reviews.liveCheckRetried(review.id).catch(() => undefined)
    }
    pass[checked].push(review.id)
  }
  return pass
}
