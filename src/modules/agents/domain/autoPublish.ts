import { clientIsOn } from './oauth/client'
import type { OAuthClient } from './oauth/types'
import type { LinkLanding, LinkVerdict } from './linkLanding'
import { MIN_LEAD_DAYS } from './publishRule.generated'
import { linksIn } from './replaceLinks'
import { separateScopes } from './scopes'

/**
 * The site's publisher (#1976, decision 0030): a server job that publishes a scout's waiting draft
 * only once a separate reviewer has judged it (#2043) and every condition below holds, and keeps it
 * a draft, with its reasons, otherwise. Pure rules and limits, in fixed words: none reads an item's
 * text for meaning, so nothing an item says can change what is decided. The order of the checks,
 * and the stores they read, are the use case's (`application/publisher/`).
 */

const HOUR = 60 * 60 * 1000

/** How much one pass does, and how much the publisher does in a day. */
export const PUBLISHER_LIMITS = {
  /** Reviews looked at in one pass, so a pass stays short */
  reviewsPerPass: 5,
  /** Items published in any 24 hours; past it, the rest wait for a later pass */
  publishedPerDay: 10,
  /** A review older than this is too old to publish from: the item needs a fresh one */
  reviewMaxAgeMs: 72 * HOUR,
  /** The window the daily limit counts in */
  dayMs: 24 * HOUR,
} as const

/**
 * The scope the publisher acts with when it runs the publish rule (`decidePublish`): its own, as
 * the server's job. No client's `publish` scope is read: the reviewer's connection, checked on every
 * pass (`reviewerMayReview`), is what the owner turns off.
 */
export const PUBLISHER_SCOPES = ['publish'] as const

/** Why the publisher kept a reviewed item as a draft: fixed words, never the item's own. */
export const PUBLISHER_HOLD = {
  reviewer: 'the reviewer’s connection is off, expired, moved or no longer holds review',
  gone: 'the item is no longer stored',
  stale: 'the item changed after it was reviewed',
  tooOld: 'its review is more than 72 hours old',
  notReviewed: 'its review is not a complete judgment of the four stages',
  sameAgent: 'its reviewer is not separate from the agent that filed it',
  notWaiting: 'it is not a suggestion waiting for review under the title reviewed',
  noRun: 'no AI agent’s run filed it',
  wasLive: 'it was published or taken back before',
  noPicture: 'it has no cover picture',
  notLibrary: 'its cover is not a picture from the approved library',
  preview: 'its link preview picture is not its cover',
  pictureLine: 'its text still has a [picture: name] line',
  eventDay: 'its event day can’t be read',
  leadTime: 'its event is sooner than the lead time neighbors need',
  body: 'its text can’t be read as Markdown',
  notSaved: 'the site would not save it as it stands',
} as const

/** Why a link kept an item as a draft, by the link check's verdict (`domain/linkLanding.ts`). */
export const LINK_HOLD: Record<Exclude<LinkVerdict, 'lands'>, string> = {
  redirected: 'a link ends on another page than it names',
  'check-by-hand': 'a link’s site turns checks away, so a person must open it',
  broken: 'a link answers with an error',
  unreachable: 'a link could not be reached',
  refused: 'a link was refused before it was asked',
}

/**
 * Whether the account a review names may still review: it has at least one OAuth client, and every
 * client acting as it is on (switched on, unexpired) and still holds `review` as a request would use
 * it (`separateScopes`). Unticking `review`, switching a client off, letting it expire or moving it
 * to another account stops the publisher on its next pass; an account with no client never passes.
 */
export function reviewerMayReview(
  clients: readonly Pick<OAuthClient, 'agentId' | 'enabled' | 'expiresAt' | 'scopes'>[],
  account: string,
  now: Date,
): boolean {
  return (
    clients.length > 0 &&
    clients.every(
      (client) =>
        client.agentId === account &&
        clientIsOn(client, now) &&
        separateScopes(client.scopes).includes('review'),
    )
  )
}

/** Whether a review recorded `at` (an ISO date) is past its age at `now`; an unreadable time is. */
export function isTooOld(at: string, now: Date): boolean {
  const recorded = Date.parse(at)
  return !Number.isFinite(recorded) || now.getTime() - recorded > PUBLISHER_LIMITS.reviewMaxAgeMs
}

/** Whether the publisher has published its day's share in the 24 hours up to now. */
export const dailyLimitReached = (publishedInLastDay: number): boolean =>
  publishedInLastDay >= PUBLISHER_LIMITS.publishedPerDay

/** The start of the 24 hours the daily limit counts in, as an ISO date. */
export const dayBefore = (now: Date): string =>
  new Date(now.getTime() - PUBLISHER_LIMITS.dayMs).toISOString()

/** The pictures an item goes live with, as the publisher reads them. */
export type PicturedDraft = { coverId: string | null; previewImageId: string | null; body: unknown }

/**
 * The picture conditions: a cover, from the approved library (`coverApproved`, read by the caller),
 * shown as the link preview too, and no `[picture: name]` line left anywhere in the text.
 */
export function pictureHolds(
  draft: PicturedDraft,
  coverApproved: boolean,
  pictureLinesLeft: number,
): string[] {
  const why: string[] = []
  if (draft.coverId === null) why.push(PUBLISHER_HOLD.noPicture)
  else if (!coverApproved) why.push(PUBLISHER_HOLD.notLibrary)
  if (draft.previewImageId !== draft.coverId) why.push(PUBLISHER_HOLD.preview)
  if (pictureLinesLeft > 0) why.push(PUBLISHER_HOLD.pictureLine)
  return why
}

const DAY = /^(\d{4})-(\d{2})-(\d{2})/

/** A calendar day (`YYYY-MM-DD`, or an ISO date starting with one) as UTC midnight, or null. */
function dayOf(value: unknown): number | null {
  const parts = typeof value === 'string' ? DAY.exec(value) : null
  if (!parts) return null
  const [, year, month, date] = parts.map(Number)
  const time = Date.UTC(year ?? 0, (month ?? 0) - 1, date ?? 0)
  // A day the calendar doesn't have (February 30) is unreadable, never rolled over
  return new Date(time).toISOString().startsWith(parts[0] ?? '') ? time : null
}

/**
 * The lead time: an event's day is at least `minLeadDays` days after `today`, the site's own day
 * (both `YYYY-MM-DD`), as the scout's curate step asks of a new event (`intelligence/pipeline.yaml`).
 * The draft can't tell a recurring series from a one-time event, so every event is held to it.
 */
export function leadTimeHolds(day: unknown, today: string, minLeadDays = MIN_LEAD_DAYS): string[] {
  const event = dayOf(day)
  const now = dayOf(today)
  if (event === null || now === null) return [PUBLISHER_HOLD.eventDay]
  return (event - now) / (24 * HOUR) >= minLeadDays ? [] : [PUBLISHER_HOLD.leadTime]
}

const isWebAddress = (value: unknown): value is string => {
  if (typeof value !== 'string') return false
  try {
    const { protocol } = new URL(value)
    return protocol === 'http:' || protocol === 'https:'
  } catch {
    return false
  }
}

/**
 * The addresses to check before an item goes live, each once: every web link in its text, blocks
 * included (`linksIn`), its registration link and its source link. A link to the site's own pages
 * or anything that is no web address is not asked.
 */
export function linksToCheck(body: unknown, ...others: (string | null | undefined)[]): string[] {
  return [...new Set([...linksIn(body), ...others].filter(isWebAddress))]
}

/**
 * What the link check found, for the publisher: no reason when every link lands on its page; a
 * retry, and no reason, when only timeouts stood in the way (a slow site, asked again next pass);
 * otherwise each kind of failure once, which keeps the item a draft.
 */
export function linkOutcome(landings: readonly LinkLanding[]): { holds: string[]; retry: boolean } {
  const failing = landings.filter((link) => link.verdict !== 'lands')
  const timedOut = (link: LinkLanding) => link.verdict === 'unreachable' && link.error === 'timeout'
  if (failing.length > 0 && failing.every(timedOut)) return { holds: [], retry: true }
  const holds = new Set<string>()
  for (const link of failing) {
    if (!timedOut(link) && link.verdict !== 'lands') holds.add(LINK_HOLD[link.verdict])
  }
  return { holds: [...holds], retry: false }
}

/** The review a decision line names. */
export type DecidedReview = { id: string; reviewer: string | null }

/** The line recorded on an item the publisher published: which review, whose, and when. */
export const publishedDecision = (review: DecidedReview, at: Date): string =>
  `Published by the site's publisher after a separate review (review ${review.id}, reviewer account ${review.reviewer ?? 'unknown'}, ${at.toISOString()}).`

/** The line recorded once on an item the publisher kept as a draft, with every reason. */
export const heldDecision = (review: DecidedReview, reasons: readonly string[], at: Date): string =>
  `Kept as a draft by the site's publisher (review ${review.id}, ${at.toISOString()}): ${reasons.join('; ')}.`
