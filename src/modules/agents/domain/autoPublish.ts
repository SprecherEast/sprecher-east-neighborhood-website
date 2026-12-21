import { isSitePath, isWebLinkAddress } from '@/platform/lib/linkAddress'

import { clientIsOn } from './oauth/client'
import type { OAuthClient } from './oauth/types'
import type { LinkLanding, LinkVerdict } from './linkLanding'
import { HOLD } from './publishRule'
import { MIN_LEAD_DAYS } from './publishRule.generated'
import { type DocumentLink, internalLinksIn, linksIn } from './replaceLinks'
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
  /** A claim older than this was left by a pass that stopped: the next pass settles or frees it */
  claimMaxAgeMs: HOUR / 2,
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
  notAnAddress: 'a link is neither a web address nor a site path',
  notOnSite: 'a link to the site names a page that is not published',
  siteAddress: 'the site’s own address can’t be read, so a link to it can’t be checked',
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
 * Every reason a held review can keep, each once: the publisher's, the link check's and the publish
 * rule's. A pass gives each at most once, so this is the longest list a review stores.
 */
export const HELD_REASONS: readonly string[] = [
  ...new Set([PUBLISHER_HOLD, LINK_HOLD, HOLD].flatMap((reasons) => Object.values(reasons))),
]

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

/**
 * Every address an item links to, each once, sorted by what the publisher does with it: `web`, an
 * http(s) address the link check asks; `sitePaths`, a path on this site (the editor's own rule,
 * `isSitePath`), and `internal`, a link to one of the site's own documents, both asked at the
 * site's own address (`siteAddress`); and `neither`, anything else (another scheme such as
 * `mailto:` or `javascript:`, `//host` or `/\host`, which leave the site, a bare `www.` name, an
 * empty address or one with a space around it), which keeps the item a draft. The text's links,
 * blocks included (`linksIn`, `internalLinksIn`), then its registration link and its source link;
 * an item with none of those two has none.
 */
export type ItemLinks = {
  web: string[]
  sitePaths: string[]
  internal: DocumentLink[]
  neither: string[]
}

export function linksOf(body: unknown, ...others: (string | null | undefined)[]): ItemLinks {
  const given = others.filter((other): other is string => typeof other === 'string')
  const links: ItemLinks = { web: [], sitePaths: [], internal: internalLinksIn(body), neither: [] }
  for (const address of new Set([...linksIn(body), ...given])) {
    if (isWebLinkAddress(address)) links.web.push(address)
    else if (isSitePath(address)) links.sitePaths.push(address)
    else links.neither.push(address)
  }
  return links
}

/**
 * A path on the site as a full address on the site's own public origin, for the link check to ask
 * as it asks any web address; `null` when the origin is no web address or the path is no path on
 * the site (`isSitePath`), so nothing is asked and the item holds.
 */
export function siteAddress(origin: string, path: string): string | null {
  if (!isWebLinkAddress(origin) || !isSitePath(path)) return null
  const site = new URL(origin)
  const address = new URL(path, site)
  return address.origin === site.origin ? address.href : null
}

/** A host as the site's own reads it: lower case, a `www.` before it not counting. */
const bareHost = (url: URL) => url.hostname.replace(/^www\./, '')

/**
 * Whether a web address is on the site's own host, written in full: the host the site's own public
 * address names, a `www.` before either not counting, and the same port, by http or https. The
 * publisher sorts it with the site's own addresses (#1977); an origin that is no web address has
 * none.
 */
export function isOnSite(origin: string, address: string): boolean {
  if (!isWebLinkAddress(origin) || !isWebLinkAddress(address)) return false
  const site = new URL(origin)
  const link = new URL(address)
  return bareHost(link) === bareHost(site) && link.port === site.port
}

/**
 * The link check's errors that say only "not now": its own deadline (`timeout`), and the DNS's
 * temporary failure, from the system's lookup (`EAI_AGAIN`), the resolver's query timing out
 * (`ETIMEOUT`, c-ares's `dns.TIMEOUT`) or the name server failing to answer (`ESERVFAIL`). Asked
 * again on the next pass, until the review is too old. Not `ECONNREFUSED`: the check gives the same
 * code for a DNS server and for the link's own server refusing, and the second is no "not now".
 */
const NOT_NOW_ERRORS: ReadonlySet<string> = new Set([
  'timeout',
  'EAI_AGAIN',
  'ETIMEOUT',
  'ESERVFAIL',
])

/** Whether the check said only "not now" of this link (`NOT_NOW_ERRORS`), or gave no answer for it. */
export const isNotNow = (link: LinkLanding | undefined): boolean =>
  link === undefined || (link.verdict === 'unreachable' && NOT_NOW_ERRORS.has(link.error ?? ''))

/**
 * What the link check found for the addresses `asked`, for the publisher: no reason when every one
 * landed on its page; a retry, and no reason, when only a "not now" failure (`NOT_NOW_ERRORS`) or
 * an address the check gave no answer for stood in the way; otherwise each kind of failure once,
 * which keeps the item a draft. An address with no answer never passes.
 */
export function linkOutcome(
  asked: readonly string[],
  landings: readonly LinkLanding[],
): { holds: string[]; retry: boolean } {
  const byUrl = new Map(landings.map((landing) => [landing.url, landing]))
  const holds = new Set<string>()
  let retry = false
  for (const url of new Set(asked)) {
    const link = byUrl.get(url)
    if (isNotNow(link)) retry = true
    else if (link !== undefined && link.verdict !== 'lands') holds.add(LINK_HOLD[link.verdict])
  }
  return holds.size > 0 ? { holds: [...holds], retry: false } : { holds: [], retry }
}

/** The review a decision line names. */
export type DecidedReview = { id: string; reviewer: string | null }

/** The line recorded on an item the publisher published: which review, whose, and when. */
export const publishedDecision = (review: DecidedReview, at: Date): string =>
  `Published by the site's publisher after a separate review (review ${review.id}, reviewer account ${review.reviewer ?? 'unknown'}, ${at.toISOString()}).`

/** The words a published line starts with for this review, up to its reviewer and time. */
const publishedLineStart = (review: Pick<DecidedReview, 'id'>) =>
  publishedDecision({ id: review.id, reviewer: null }, new Date(0)).split(', reviewer account ')[0]

/**
 * The line the publisher wrote in an item's decision record publishing this review, as written (the
 * publish's own decision, so the desk can find its version), or `null` when there is none.
 */
export const publishedLineOf = (
  record: string | null,
  review: Pick<DecidedReview, 'id'>,
): string | null =>
  (record ?? '')
    .split('\n')
    .filter((line) => line.startsWith(`${publishedLineStart(review)}, `))
    .at(-1) ?? null

/** The start of the time before which a claim was left by a pass that stopped, as an ISO date. */
export const claimsLeftBefore = (now: Date): string =>
  new Date(now.getTime() - PUBLISHER_LIMITS.claimMaxAgeMs).toISOString()

/** The line recorded once on an item the publisher kept as a draft, with every reason. */
export const heldDecision = (review: DecidedReview, reasons: readonly string[], at: Date): string =>
  `Kept as a draft by the site's publisher (review ${review.id}, ${at.toISOString()}): ${reasons.join('; ')}.`
