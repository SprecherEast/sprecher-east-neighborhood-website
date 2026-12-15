import { lastDecision, type ReviewState } from '@/platform/lib'

import {
  type DecidedReview,
  HELD_REASONS,
  LINK_HOLD,
  linkOutcome,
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
  /** A publish older than this when its check comes due is no longer asked: it is `skipped` */
  maxAgeMs: 24 * 60 * MINUTE,
} as const

/**
 * What a live check came to, as the review log keeps it: its page and links `lands`, `taken-back`
 * to the review queue, `skipped` because what is live is no longer the publisher's (staff changed
 * it, took it back or published another version), the item is gone, it could not be read by the
 * last try, or it was published more than a day before; `unreachable` when the site's own page or
 * links could not be confirmed by the last try, which is the site's trouble, not the item's; or
 * `not-taken-back` when the site would not save the take-back by the last try. The last two are
 * logged as errors, for staff.
 */
export const LIVE_CHECKS = [
  'lands',
  'taken-back',
  'skipped',
  'unreachable',
  'not-taken-back',
] as const
export type LiveCheck = (typeof LIVE_CHECKS)[number]

/** Why a live check took an item back, beside the link check's own words (`LINK_HOLD`). */
export const LIVE_CHECK_HOLD = {
  page: 'its own page on the site did not answer as it should when checked live',
  check: 'its live check could not be completed',
} as const

/** Every reason a live check can give: its own, and the publisher's and link check's words. */
const LIVE_CHECK_REASONS: readonly string[] = [...Object.values(LIVE_CHECK_HOLD), ...HELD_REASONS]

/** Of `reasons`, the fixed lines the publisher or its live check gives, and nothing else. */
export const fixedReasons = (reasons: readonly string[]): string[] =>
  reasons.filter((reason) => LIVE_CHECK_REASONS.includes(reason))

/** Whether a publish at `publishedAt` (an ISO date) is too old to check at `now`; an unreadable time is. */
export function isPastLiveCheck(publishedAt: string, now: Date): boolean {
  const published = Date.parse(publishedAt)
  return !Number.isFinite(published) || now.getTime() - published > LIVE_CHECK_LIMITS.maxAgeMs
}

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

/** The statuses by which the site says it has no such page: not found, and gone. */
const NOT_ON_SITE: ReadonlySet<number> = new Set([404, 410])

/**
 * Where an item is live on the site, as the live check asks it: its `address`; `not-published`
 * when the site no longer publishes it; or `no-address` when it has a path but the site's own
 * address can't make a web address of it, which says nothing of the item (#1977).
 */
export type LivePage = { address: string } | 'not-published' | 'no-address'

/** The control page of a collection: its index, which answers while the site itself is up. */
export const controlPathOf = (collection: 'events' | 'posts'): string => `/${collection}`

/**
 * What the site answered of one of its own addresses: it `lands`; it is `gone` (not found, or
 * gone); `failing`, a server error or a redirect, which may be the item's own page or the whole
 * site; or anything else, `unreachable`: no answer, a refused connection, a TLS failure, its edge
 * turning the check away, an address the guard refuses. Only the site saying it has no such page
 * is about the item by itself; the rest is about reaching the site (#1977).
 */
function siteAnswerOf(
  landing: LinkLanding | undefined,
): 'lands' | 'gone' | 'failing' | 'unreachable' {
  if (landing?.verdict === 'lands') return 'lands'
  if (landing?.verdict === 'broken' && NOT_ON_SITE.has(landing.status ?? 0)) return 'gone'
  if (landing?.verdict === 'redirected') return 'failing'
  if (landing?.verdict === 'broken' && (landing.status ?? 0) >= 500) return 'failing'
  return 'unreachable'
}

/**
 * Whether the live check asks the collection's control page (`controlPathOf`) in this pass: on the
 * last try, when the item's own page answered with a server error or a redirect, so the control
 * tells the item's trouble from the site's.
 */
export function asksControl(
  page: LivePage,
  landings: readonly LinkLanding[],
  lastTry: boolean,
): boolean {
  if (!lastTry || typeof page !== 'object') return false
  return siteAnswerOf(landings.find((landing) => landing.url === page.address)) === 'failing'
}

/** What the site answered of the item's own page, the control page deciding a failing one. */
function pageAnswerOf(
  page: LivePage,
  control: string | null,
  byUrl: ReadonlyMap<string, LinkLanding>,
): 'lands' | 'gone' | 'unreachable' {
  if (page === 'not-published') return 'gone'
  if (page === 'no-address') return 'unreachable'
  const answer = siteAnswerOf(byUrl.get(page.address))
  if (answer !== 'failing') return answer
  // The site answers its control page: the server error or redirect is this item's own
  return control !== null && siteAnswerOf(byUrl.get(control)) === 'lands' ? 'gone' : 'unreachable'
}

/** What one live check found: every reason to take the item back, or to ask again, or neither. */
export type LiveCheckFinding = { takeBack: string[]; retry: boolean; unreachable: boolean }

/**
 * What the link check found of the item's own page (`page`), of the collection's control page when
 * it was asked (`control`, see `asksControl`), of its links to the site (`site`) and of its other
 * links (`links`), for the live check. The page and the site's addresses are the site's own: only
 * "no such page" takes the item back, or, on the last try, a server error or a redirect on its own
 * page while the control page lands; anything else is a site that could not be confirmed, asked
 * again, and on the last try `unreachable`, never a take-back. Every other link keeps the publish
 * check's rules (`linkOutcome`): a lasting failure takes it back at once, a "not now" one is asked
 * again, and on the last try takes it back as a link that could not be reached. Each reason once.
 */
export function liveCheckOutcome(
  asked: {
    page: LivePage
    control?: string | null
    site: readonly string[]
    links: readonly string[]
  },
  landings: readonly LinkLanding[],
  lastTry: boolean,
): LiveCheckFinding {
  const byUrl = new Map(landings.map((landing) => [landing.url, landing]))
  const page = pageAnswerOf(asked.page, lastTry ? (asked.control ?? null) : null, byUrl)
  const site = [...new Set(asked.site)].map((url) => siteAnswerOf(byUrl.get(url)))
  const links = linkOutcome(asked.links, landings)
  const reasons = new Set<string>([
    ...(page === 'gone' ? [LIVE_CHECK_HOLD.page] : []),
    ...(site.includes('gone') ? [LINK_HOLD.broken] : []),
    ...links.holds,
    ...(links.retry && lastTry ? [LINK_HOLD.unreachable] : []),
  ])
  if (reasons.size > 0) return { takeBack: [...reasons], retry: false, unreachable: false }
  const siteDown = page === 'unreachable' || site.some((answer) => answer !== 'lands')
  return {
    takeBack: [],
    retry: !lastTry && (links.retry || siteDown),
    unreachable: lastTry && siteDown,
  }
}
