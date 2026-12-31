import type { ItemId } from '@/platform/lib'

import { fixedReasons } from './liveCheck'
import type { SettledReview } from './publisherPorts'
import { JUDGMENT_HOLDS } from './publishRule'

/*
 * The site's publisher's decisions as the scout's report reads them (#1977, decision 0031): each
 * item a run filed that the publisher published, held, or took back after its live check, in fixed
 * words only, so nothing an item or a page says reaches the report through it.
 */

/** Why an item the publisher published passed: what every publish has in common. */
const PASSED = [
  'a separate AI agent reviewed it and judged all four stages routine',
  'every check of the site’s publisher held: the reviewer’s access, the version reviewed, the publish rule, the pictures, the lead time and every link',
] as const

/**
 * The one line a hold gives for whatever the separate review found (`JUDGMENT_HOLDS`), so the
 * report never tells the agent that filed an item how its reviewer judged it (#1977).
 */
export const NOT_CLEARED = 'a separate review did not clear it for automatic publishing'

/** A hold's reasons for the report: the fixed lines, the reviewer's judgment as one line, each once. */
const heldReasons = (reasons: readonly string[]): string[] => [
  ...new Set(
    fixedReasons(reasons).map((reason) => (JUDGMENT_HOLDS.has(reason) ? NOT_CLEARED : reason)),
  ),
]

/** What the live check said of a published item, so far. */
export const PASSED_LIVE_CHECK = {
  lands: 'its page and its links landed again once it was live',
  toCome: 'its check on the live page is still to come',
  skipped:
    'its live check was skipped: staff changed it or took it back first, or it could not be checked in time',
  unreachable:
    'its own page or a link to the site could not be confirmed when checked live, so staff were told',
  'not-taken-back':
    'its live check found a reason to take it back, and the site would not save that, so staff were told',
} as const

/** One decision, for the report: the item, what came of it, when, and why. */
export type PublisherDecisionEntry = {
  outcome: 'published' | 'held' | 'taken-back'
  collection: SettledReview['collection']
  id: ItemId
  title: string
  /**
   * When it was published or held, as an ISO date; or when its live check took it back, could not
   * confirm the site, could not save the take-back or skipped it, so the report after that reads it.
   */
  at: string
  /** The address it is live at, for an item still published; `null` otherwise. */
  address: string | null
  /** Why it passed, for a publish; every fixed reason, for a hold or a take-back. */
  reasons: string[]
}

/** A settled review as the report lists it; `address` is where its item is live now, if it is. */
export function reportEntry(review: SettledReview, address: string | null): PublisherDecisionEntry {
  const item = { collection: review.collection, id: review.item, title: review.title }
  if (review.status === 'held') {
    return {
      outcome: 'held',
      ...item,
      at: review.decidedAt,
      address: null,
      reasons: heldReasons(review.reasons),
    }
  }
  if (review.liveCheck === 'taken-back') {
    const at = review.liveCheckedAt ?? review.decidedAt
    return {
      outcome: 'taken-back',
      ...item,
      at,
      address: null,
      reasons: fixedReasons(review.reasons),
    }
  }
  const live = PASSED_LIVE_CHECK[review.liveCheck ?? 'toCome']
  // What would have taken it back, for an item the site would not take back
  const found = review.liveCheck === 'not-taken-back' ? fixedReasons(review.reasons) : []
  // A check that ended other than landing is news of its own: listed at its time, so the report
  // after it reads it too
  const news = review.liveCheck !== null && review.liveCheck !== 'lands'
  return {
    outcome: 'published',
    ...item,
    at: news ? (review.liveCheckedAt ?? review.decidedAt) : review.decidedAt,
    address,
    reasons: [...PASSED, live, ...found],
  }
}
