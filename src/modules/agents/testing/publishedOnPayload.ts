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

import { deleteExpiredRuns as deleteRuns } from '../cms/runRetention'
import { type PublishedReach, publishedOf } from '../cms/tools/suggestionStores'

/*
 * The run log's published reads on real Payload, for its `*.payload.test.ts` files (#1874): the
 * suggestion store each area binds (`payloadSuggestions`), cut to its `published` reads by the
 * production `publishedOf`, so these tests run through the same narrowing `cms.ts` applies. Those
 * reads depend on the collection alone, so this store's own mapping is never used; the areas'
 * bindings are theirs, and this module may not import them. The keeper hooks those tests also run
 * are the ones `payload.config.ts` binds.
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

/** The retention task's deletion on these reads, at the time given. */
export const deleteExpiredRuns = (req: PayloadRequest, now?: number) =>
  deleteRuns(req, publishedOnPayload, now)
