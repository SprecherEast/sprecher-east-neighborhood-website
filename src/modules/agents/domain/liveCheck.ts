import { lastDecision, type ReviewState } from '@/platform/lib'

import {
  type DecidedReview,
  HELD_REASONS,
  isNotNow,
  LINK_HOLD,
  publishedLineOf,
} from './autoPublish'
import type { LinkLanding } from './linkLanding'

/*
 * The live check (#1977, decision 0031): once an item the site's publisher put live has been up a
 * few minutes, the publisher asks its own page on the site and every link it shows once more, and
 * takes the item back to the review queue when one no longer lands. Pure rules, in fixed words:
 * none reads an item's text for its meaning. It only ever takes an item back, never publishes, and
 * only while what is live is still the version the publisher's own publish wrote.
 */

const MINUTE = 60 * 1000

/** When the live check runs, how often it asks again, and how much one pass checks. */
export const LIVE_CHECK_LIMITS = {
  /** How long an item is live before it is checked, so its page has been built */
  afterMs: 10 * MINUTE,
  /** Passes a "not now" failure is asked on; on the last one it takes the item back */
  tries: 3,
  /** Live checks in one pass */
  perPass: 5,
} as const

/**
 * What a live check came to, as the review log keeps it: its links `lands`, `taken-back` to the
 * review queue, or `skipped` because what is live is no longer the publisher's (staff changed it,
 * took it back or published another version), or the item is gone.
 */
export const LIVE_CHECKS = ['lands', 'taken-back', 'skipped'] as const
export type LiveCheck = (typeof LIVE_CHECKS)[number]

/** Why a live check took an item back, beside the link check's own words (`LINK_HOLD`). */
export const LIVE_CHECK_HOLD = {
  page: 'its own page on the site did not answer as it should when checked live',
} as const

/** Every reason a live check can give: its own, and the publisher's and link check's words. */
const LIVE_CHECK_REASONS: readonly string[] = [...Object.values(LIVE_CHECK_HOLD), ...HELD_REASONS]

/** Of `reasons`, the fixed lines the publisher or its live check gives, and nothing else. */
export const fixedReasons = (reasons: readonly string[]): string[] =>
  reasons.filter((reason) => LIVE_CHECK_REASONS.includes(reason))

/** The time before which a publish is due its live check, as an ISO date. */
export const liveCheckDueBefore = (now: Date): string =>
  new Date(now.getTime() - LIVE_CHECK_LIMITS.afterMs).toISOString()

/** The line recorded on an item its live check took back: which review, when, and every reason. */
export const takenBackLiveDecision = (
  review: Pick<DecidedReview, 'id'>,
  reasons: readonly string[],
  at: Date,
): string =>
  `Taken back by the site's publisher after its live check (review ${review.id}, ${at.toISOString()}): ${reasons.join('; ')}.`

/** The words a take-back line of this review starts with, up to its time. */
const takenBackLineStart = (review: Pick<DecidedReview, 'id'>) =>
  `${takenBackLiveDecision(review, [], new Date(0)).split(', ')[0]}, `

/**
 * The reasons this review's take-back line gives, the newest such line in the record: each one the
 * live check can give, and nothing else, so a line that was changed adds no words of its own. For
 * a take-back that saved before its review recorded it, which the next pass records (#1977).
 */
export function takenBackReasonsOf(
  record: string | null,
  review: Pick<DecidedReview, 'id'>,
): string[] {
  const start = takenBackLineStart(review)
  const line = (record ?? '')
    .split('\n')
    .filter((each) => each.startsWith(start))
    .at(-1)
  const given = line?.split('): ').slice(1).join('): ').replace(/\.$/, '').split('; ') ?? []
  return fixedReasons(given)
}

/**
 * Whose version is live, as the live check may act on it: `ours` when the item is live with no
 * revision waiting, and its latest version is the very one this review's publish wrote (its record
 * ends with the publisher's line and the version below it doesn't: every later save carries the
 * line forward, as `confirmLive` reads the history); `taken-back` when its record ends with this
 * review's take-back line; `unknown` while the version history can't be read; otherwise
 * `not-ours`, which the check leaves as it is.
 */
export function liveVersionOf(
  state: ReviewState,
  review: Pick<DecidedReview, 'id'>,
): 'ours' | 'not-ours' | 'taken-back' | 'unknown' {
  const last = lastDecision(state.publishDecision)
  if (last.startsWith(takenBackLineStart(review))) return 'taken-back'
  if (state.latestVersion === null || !state.previousVersionKnown) return 'unknown'
  const line = publishedLineOf(state.publishDecision, review)
  const ours =
    line !== null &&
    last === line &&
    lastDecision(state.previousDecision) !== line &&
    state.liveStatus === 'published' &&
    state.latestStatus === 'published'
  return ours ? 'ours' : 'not-ours'
}

/**
 * What the link check found of the item's own page (`page`, `null` when it has no address on the
 * site) and of each of its links, for the live check: every reason to take it back, each once, or a
 * retry when only a "not now" failure or a missing answer stood in the way (`isNotNow`). On the
 * last try such a failure takes it back too, so a check never stays open for good: the page with
 * its own reason, a link as one that could not be reached.
 */
export function liveCheckOutcome(
  asked: { page: string | null; links: readonly string[] },
  landings: readonly LinkLanding[],
  lastTry: boolean,
): { takeBack: string[]; retry: boolean } {
  const byUrl = new Map(landings.map((landing) => [landing.url, landing]))
  const reasons = new Set<string>()
  let retry = false
  const notNow = (reason: string) => {
    if (lastTry) reasons.add(reason)
    else retry = true
  }
  const page = asked.page === null ? undefined : byUrl.get(asked.page)
  if (asked.page === null) reasons.add(LIVE_CHECK_HOLD.page)
  else if (isNotNow(page)) notNow(LIVE_CHECK_HOLD.page)
  else if (page?.verdict !== 'lands') reasons.add(LIVE_CHECK_HOLD.page)
  for (const url of new Set(asked.links)) {
    const link = byUrl.get(url)
    if (isNotNow(link)) notNow(LINK_HOLD.unreachable)
    else if (link !== undefined && link.verdict !== 'lands') reasons.add(LINK_HOLD[link.verdict])
  }
  return reasons.size > 0 ? { takeBack: [...reasons], retry: false } : { takeBack: [], retry }
}
