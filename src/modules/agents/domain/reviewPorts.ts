import type { ItemId } from '@/platform/lib'

import type { Caller } from './caller'
import type { SUGGESTION_COLLECTIONS } from './suggestion'

/*
 * The separate reviewer's flows (#2043, #2044): what its two tools ask of the core, the packet a
 * waiting draft is judged from and the answers a review gets. The review log they write to is a
 * storage port (`ReviewLog` in `ports.ts`).
 */

/**
 * One waiting draft as the reviewer judges it (#2043): what a neighbor would read, where it came
 * from, and the version token a review must name. Never the run or the account that filed it.
 */
export type ReviewPacket = {
  collection: (typeof SUGGESTION_COLLECTIONS)[number]
  id: ItemId
  title: string
  /** The version the packet was read from: `recordReview` refuses any other. */
  version: string
  /** The card text. */
  summary: string
  bodyMarkdown: string
  categoryIds: readonly ItemId[]
  coverId: ItemId | null
  previewImageId: ItemId | null
  source: { name: string | null; url: string | null; externalId: string | null }
  /** The last day, `YYYY-MM-DD`, a post is current news; `null` when it names none, and for an event. */
  activeUntil: string | null
  /** An event's day, times and registration link; `null` for a post. */
  event: {
    day: string
    timeStart: string | null
    timeEnd: string | null
    registrationUrl: string | null
  } | null
}

/** A review kept, pending until the publisher decides. */
export type Recorded = { status: 'recorded'; id: ItemId }

/**
 * A review refused, for the edge to word: an input with a field missing, extra or out of shape
 * (`invalid`); a judgment that isn't a complete review (`unreadable`); no waiting suggestion with
 * that id and that exact title, one answer for both (`not-found`); an item filed by the caller, or
 * whose filer can't be read (`not-separate`); or a version that is no longer the latest (`stale`).
 */
export type ReviewRefusal = {
  refused: 'invalid' | 'unreadable' | 'not-found' | 'not-separate' | 'stale'
}

/**
 * What the reviewer's two tools ask of the core (#2044), bound to one request's stores by `cms.ts`:
 * the review desks' reads, the run log's owner read and the review log. Each takes the caller the
 * edge checked; the tool checks the `review` scope before either runs.
 */
export type ReviewFlows = {
  /** The waiting drafts the caller may judge, at most `limit` (`findReviewQueue`). */
  findReviewQueue(caller: Caller | null, limit: number): Promise<ReviewPacket[]>
  /** Keeps the caller's judgment of one waiting draft, bound to the version it read (`recordReview`). */
  recordReview(caller: Caller | null, input: unknown): Promise<Recorded | ReviewRefusal>
}
