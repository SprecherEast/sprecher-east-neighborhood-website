import type { ItemId, RichTextValue, SuggestedEvent, SuggestedItem } from '@/platform/lib'
import {
  inMemoryEventSuggestions,
  inMemoryPostSuggestions,
} from '@/platform/lib/testing/inMemorySuggestions'

import { findReviewQueue } from '../application/reviews/findReviewQueue'
import { recordReview } from '../application/reviews/recordReview'
import type { Caller } from '../domain/caller'
import { REVIEWED } from '../domain/review.fixtures'
import { inMemoryReviewLog } from './inMemoryReviewLog'
import { inMemoryRunLog } from './inMemoryRunLog'

/**
 * The review use cases' world (#2043): fresh fakes for each test, the scout (`10`) that files
 * drafts on its run `scout-1`, and a separate reviewer (`11`) to review them as.
 */

export const SCOUT: Caller = { id: '10', scopes: ['read', 'suggest'], credential: 'oauth' }
export const REVIEWER: Caller = { id: '11', scopes: ['read', 'review'], credential: 'oauth' }

/** A body as the fake reads it from Markdown. */
const body = (markdown: string) => ({ markdown }) as unknown as RichTextValue

export const FILED_POST: SuggestedItem = {
  title: 'Holiday trash pickup moves a day',
  slug: 'holiday-trash-pickup-moves-a-day-abcdef12',
  summary: 'Trash pickup moves one day later this week.',
  body: body('Pickup moves [one day later](https://www.cityofmadison.com/streets).'),
  categoryIds: ['c1'],
  imageId: '20',
  sourceName: 'City of Madison Streets Division',
  sourceUrl: 'https://www.cityofmadison.com/streets/trash-recycling/holiday',
  externalId: 'city-streets-holiday-collection:2026-12-25',
  contentHash: 'abcdef12'.repeat(8),
  audience: ['families'],
}

export const FILED_EVENT: SuggestedEvent = {
  ...FILED_POST,
  title: 'Tree lighting',
  slug: 'tree-lighting-12345678',
  externalId: 'parks:tree-lighting',
  contentHash: '12345678'.repeat(8),
  day: '2026-12-20',
  timeStart: '17:00',
  timeEnd: '19:00',
  venue: 'Reindahl Park',
  address: null,
}

export type ReviewHarness = ReturnType<typeof reviewHarness>

/**
 * Fresh fakes, with `queue` and `record` on them as the reviewer unless a test says otherwise;
 * `historyUnreadable` gives stores that can't read an item's version.
 */
export function reviewHarness({ historyUnreadable = false } = {}) {
  const posts = inMemoryPostSuggestions({ historyUnreadable })
  const events = inMemoryEventSuggestions({ historyUnreadable })
  const runLog = inMemoryRunLog(
    [
      { id: '1', runId: 'scout-1', agent: SCOUT.id },
      { id: '2', runId: 'reviewer-1', agent: REVIEWER.id },
      { id: '3', runId: 'ownerless-1', agent: null },
    ],
    REVIEWER.id,
  )
  const reviews = inMemoryReviewLog()
  const desks = { posts: posts.desk, events: events.desk }

  /** Files a held draft on `run`, as `submitSuggestion` would; its id. */
  async function file(
    suggestion: SuggestedItem | SuggestedEvent = FILED_POST,
    run = 'scout-1',
  ): Promise<ItemId> {
    const filing = { publish: false, decision: 'Filed.', agentRunId: run, sourceRunId: null }
    const answer =
      'day' in suggestion
        ? await events.intake.store(suggestion, filing)
        : await posts.intake.store(suggestion, filing)
    if (answer.status !== 'stored') throw new Error('The fake did not store the suggestion')
    return answer.id
  }

  /** A complete review of the post `id` as it stands now. */
  async function inputFor(id: ItemId, collection: 'posts' | 'events' = 'posts') {
    const item = await desks[collection].read(id)
    return {
      collection,
      id,
      title: item?.state.title ?? '',
      version: item?.state.latestVersion ?? '',
      judgment: REVIEWED,
    }
  }

  const queue = (limit = 10, caller: Caller | null = REVIEWER) =>
    findReviewQueue({ desks, runLog }, caller, limit)

  const record = (
    input: unknown,
    caller: Caller | null = REVIEWER,
    at = new Date('2026-12-14T12:00:00.000Z'),
  ) => recordReview({ desks, runLog, reviews }, caller, input, at)

  return { posts, events, runLog, reviews, file, inputFor, queue, record }
}
