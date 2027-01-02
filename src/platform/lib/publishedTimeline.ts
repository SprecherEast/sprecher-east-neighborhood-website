import type { ItemId } from './itemId'

/*
 * The timelines of the site's published posts and events as their owners give them to the follow-ups
 * list (#2284): what each milestone says and the days it means, and nothing else of the item.
 */

/** The content types whose text can hold a timeline. */
export type TimelineCollection = 'events' | 'posts'

/** One milestone: what a neighbor reads, and the days it covers. */
export type PublishedMilestone = {
  /** The date as the editor typed it: "Jan 12", "Spring 2027". */
  label: string
  title: string
  /** Whether the editor has said how it ended: done, cancelled or moved. Nothing is left to look at. */
  settled: boolean
  /** Where the editor linked it, as typed: a web address or a path on the site. */
  link: string | null
  /** The day to look at it and the last day it covers (`YYYY-MM-DD`), `null` when unreadable. */
  days: { lookOn: string; until: string | null } | null
}

/**
 * The moment (ISO) an item's dates with no year are read from, on its page and in the follow-ups list:
 * when it was added, or published if that is earlier. A later publish date is not used, because saving
 * an event can renew it, which would carry its passed dates into the next year.
 */
export const timelineDatesFrom = (item: {
  createdAt: string
  publishedAt?: string | null
}): string =>
  item.publishedAt && item.publishedAt < item.createdAt ? item.publishedAt : item.createdAt

/** One published item's milestones, in reading order, with the path neighbors open it at. */
export type PublishedTimeline = {
  collection: TimelineCollection
  id: ItemId
  path: string
  milestones: PublishedMilestone[]
}

/** Every timeline of one content type, read on a request; a read that fails throws. */
export type PublishedTimelines<Request> = (request: Request) => Promise<PublishedTimeline[]>
