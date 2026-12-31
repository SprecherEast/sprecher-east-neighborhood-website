import type { ItemId, SuggestedItem } from '@/platform/lib'
import {
  inMemoryEventSuggestions,
  inMemoryPostSuggestions,
} from '@/platform/lib/testing/inMemorySuggestions'

import type { Caller } from '../domain/caller'
import type { PublishStores, TakeBackStores } from '../domain/ownersWordPorts'
import { revisionDecision } from '../domain/revision'
import { inMemoryRunLog } from './inMemoryRunLog'
import { FILED_EVENT, FILED_POST, SCOUT } from './reviewHarness'

/**
 * The world of the flows on the owner's word (#1934), on fresh fakes for each test: the owner's
 * connection (`2`, OAuth with `publish`) with its own run `owner-1`, the scout's run `scout-1`
 * that files the suggestions, and helpers to file items in the states the review rules read.
 */

export const OWNER: Caller = {
  id: '2',
  scopes: ['read', 'suggest', 'publish'],
  credential: 'oauth',
}

export type OwnersWordWorld = ReturnType<typeof ownersWordWorld>

export function ownersWordWorld({ refreshFails = false, historyUnreadable = false } = {}) {
  const posts = inMemoryPostSuggestions({ refreshFails, historyUnreadable })
  const events = inMemoryEventSuggestions({ refreshFails, historyUnreadable })
  const runLog = inMemoryRunLog(
    [
      { id: '1', runId: 'scout-1', agent: SCOUT.id },
      { id: '2', runId: 'owner-1', agent: OWNER.id },
    ],
    OWNER.id,
  )
  let filed = 0

  /** A suggestion unlike every other, so the store keeps each one. */
  const unique = (extra: Partial<SuggestedItem>): SuggestedItem => {
    filed += 1
    return {
      ...FILED_POST,
      externalId: `city:${filed}`,
      contentHash: `${filed}`.padStart(64, '0'),
      ...extra,
    }
  }

  /** Stores a post on the scout's run, held or live; its id. */
  async function store(extra: Partial<SuggestedItem>, publish: boolean): Promise<ItemId> {
    const filing = { publish, decision: 'Filed.', agentRunId: 'scout-1', sourceRunId: null }
    const answer = await posts.intake.store(unique(extra), filing)
    if (answer.status !== 'stored') throw new Error('The fake did not store the post')
    return answer.id
  }

  /** The post `id` as the desk reads it now. */
  async function read(id: ItemId) {
    const item = await posts.desk.read(id)
    if (!item) throw new Error('The post is gone')
    return item
  }

  return {
    posts,
    events,
    runLog,
    read,
    eventTitle: FILED_EVENT.title,
    /** A held suggestion, nothing of it live. */
    file: (extra: Partial<SuggestedItem> = {}) => store(extra, false),
    /** A live, approved post. */
    fileLive: (extra: Partial<SuggestedItem> = {}) => store(extra, true),
    /** A held event suggestion. */
    async fileEvent(): Promise<ItemId> {
      const filing = {
        publish: false,
        decision: 'Filed.',
        agentRunId: 'scout-1',
        sourceRunId: null,
      }
      const answer = await events.intake.store(FILED_EVENT, filing)
      if (answer.status !== 'stored') throw new Error('The fake did not store the event')
      return answer.id
    },
    /** A live post with a revision `draftRevision` drafted pending on it, under `title`. */
    async liveWithRevision(title: string): Promise<ItemId> {
      const id = await store({}, true)
      const decision = revisionDecision(OWNER.id, new Date('2026-12-13T10:00:00.000Z'), ['title'])
      await posts.desk.saveDraft(id, { title }, { decision, versionOnly: true })
      return id
    },
    /** The title visitors read of the post `id`, or `null` while nothing of it is live. */
    liveTitle: async (id: ItemId) => (await posts.published.among([id]))[0]?.title ?? null,
    /** The run a live post names as the one it was reviewed from. */
    sourceRunOf: async (id: ItemId) =>
      (await posts.published.fromRuns(['scout-1', 'owner-1'])).find((item) => item.id === id)
        ?.sourceRunId ?? null,
    /** The stores publishing is given: the desks' read and publish, and the run log. */
    publishStores: (): PublishStores => ({
      desks: { posts: posts.desk, events: events.desk },
      runLog,
    }),
    /** The stores a take-back is given: the desks' read and take-back. */
    takeBackStores: (): TakeBackStores => ({ desks: { posts: posts.desk, events: events.desk } }),
  }
}
