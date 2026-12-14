import { vi } from 'vitest'

import type { ItemId } from '@/platform/lib'
import { inMemoryCategoryStore } from '@/platform/lib/testing/inMemoryCategoryStore'
import {
  inMemoryEventSuggestions,
  inMemoryPostSuggestions,
} from '@/platform/lib/testing/inMemorySuggestions'

import { type SubmitStores, submitSuggestion } from '../application/suggestions/submitSuggestion'
import type { Caller } from '../domain/caller'
import type { IntakesByCollection, PublishRuleSettings, SuggestionRequest } from '../domain/ports'
import { FACTS, ROUTINE } from '../domain/publishRule.fixtures'
import { inMemoryRunLog } from './inMemoryRunLog'

/** The use case's tests' world (#1933): fresh fakes for each test, and a caller to file as. */

export const SCOUT: Caller = {
  id: '10',
  scopes: ['read', 'suggest', 'publish'],
  credential: 'oauth',
}

/** `trash-recycling` (no picture) under `city` (picture 20); `library` (picture 30); `politics`. */
const CATEGORIES = [
  { id: 'c1', slug: 'trash-recycling', title: 'Trash', parentId: 'c2', defaultPicture: null },
  { id: 'c2', slug: 'city', title: 'City', parentId: null, defaultPicture: '20' },
  { id: 'c3', slug: 'library', title: 'Library', parentId: null, defaultPicture: '30' },
  { id: 'c4', slug: 'politics', title: 'Politics', parentId: null, defaultPicture: null },
]

/** A routine City post that meets every condition of the publish rule (`FACTS`). */
export const POST: SuggestionRequest = {
  collection: 'posts',
  title: 'Holiday trash pickup moves a day',
  bodyMarkdown: 'Pickup moves one day later.',
  summary: 'Trash pickup moves one day later this week.',
  categories: ['trash-recycling'],
  sourceName: FACTS.sourceName as string,
  sourceUrl: FACTS.sourceUrl as string,
  externalId: FACTS.externalId as string,
  contentHash: 'abcdef12'.repeat(8),
  audience: ['families'],
  runId: 'scout-1',
  judgment: ROUTINE,
}

export const EVENT: SuggestionRequest = {
  ...POST,
  collection: 'events',
  title: 'Tree lighting',
  startsAt: '2026-12-05T23:00:00.000Z',
  endsAt: '2026-12-06T01:00:00.000Z',
  venue: 'Reindahl Park',
  address: null,
}

/** The switch on, with the post's category and `library` listed. */
export const ON: PublishRuleSettings = {
  switchOn: true,
  categories: ['trash-recycling', 'library'],
}

/** The caller's run `scout-1`, and another agent's run `other-1`. */
const runLog = () =>
  inMemoryRunLog(
    [
      { id: '1', runId: 'scout-1', agent: '10' },
      { id: '2', runId: 'other-1', agent: '12' },
    ],
    '10',
  )

export type Harness = ReturnType<typeof harness>

/** Fresh fakes, and `submit` on them as `SCOUT` unless a test says otherwise. */
export function harness() {
  const posts = inMemoryPostSuggestions()
  const events = inMemoryEventSuggestions()
  const settings = { read: vi.fn(async (): Promise<PublishRuleSettings> => ON) }
  const categories = inMemoryCategoryStore(CATEGORIES)
  const log = vi.fn()

  /** The stores, with an intake replaced where a test needs one that answers as it says. */
  const stores = (suggestions: Partial<IntakesByCollection> = {}): SubmitStores => ({
    runLog: runLog(),
    suggestions: { posts: posts.intake, events: events.intake, ...suggestions },
    categories,
    settings,
  })

  const submit = (request: SuggestionRequest, caller: Caller | null = SCOUT, using = stores()) =>
    submitSuggestion(using, caller, request, log)

  /** What the post intake stored under `id`: its decision record and whether it is live. */
  const storedPost = async (id: ItemId) => {
    const item = await posts.desk.read(id)
    return item && { decision: item.state.publishDecision, live: item.state.liveStatus }
  }

  return { posts, events, settings, categories, log, stores, submit, storedPost }
}
