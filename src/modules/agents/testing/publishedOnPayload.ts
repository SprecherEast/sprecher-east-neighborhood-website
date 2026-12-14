import type { PayloadRequest } from 'payload'

import type {
  EventChanges,
  EventDraft,
  PostChanges,
  PostDraft,
  SuggestedEvent,
  SuggestedItem,
} from '@/platform/lib'
import { payloadSuggestions } from '@/platform/payload/suggestionStore'

import { runUpkeep } from '../application/runs/runUpkeep'
import { type PublishedReach, publishedOf } from '../cms/tools/suggestionStores'
import { agentsAdapter } from '../data/adapter'

/*
 * The run log's published reads on real Payload, for its `*.payload.test.ts` files (#1874): the
 * suggestion store each area binds (`payloadSuggestions`), cut to its `published` reads by the
 * production `publishedOf`, so these tests run through the same narrowing and the same stored-id
 * check `cms.ts` applies. Those reads depend on the collection alone, so this store's own mapping
 * is never used; the areas' bindings are theirs, and this module may not import them. The keeper
 * hooks those tests also run are the ones `payload.config.ts` binds; the cleanup runs here as the
 * hourly task runs it, through the upkeep use cases on the adapter's run log (#1931).
 */

/** Stands in for an area's own mapping, which the published reads never call. */
const notForTheRunLog = (): never => {
  throw new Error('The run log only reads what is published.')
}
const unmapped = {
  toStored: notForTheRunLog,
  toDraft: notForTheRunLog,
  toStoredChanges: notForTheRunLog,
}

export const publishedOnPayload: PublishedReach = publishedOf({
  events: payloadSuggestions<SuggestedEvent, EventDraft, EventChanges>({
    collection: 'events',
    ...unmapped,
  }),
  posts: payloadSuggestions<SuggestedItem, PostDraft, PostChanges>({
    collection: 'posts',
    ...unmapped,
  }),
})

/** The retention task's deletion on these reads (or others given), at the time given. */
export const deleteExpiredRuns = (
  req: PayloadRequest,
  now: number,
  reach: PublishedReach = publishedOnPayload,
) =>
  runUpkeep(agentsAdapter.runLogFor(req), {
    events: reach.events(req),
    posts: reach.posts(req),
  }).deleteExpiredRuns(now)
