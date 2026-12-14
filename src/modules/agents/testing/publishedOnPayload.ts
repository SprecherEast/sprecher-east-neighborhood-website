import type { PayloadRequest } from 'payload'

import type { PostChanges, PostDraft, SuggestedItem } from '@/platform/lib'
import { payloadSuggestions } from '@/platform/payload/suggestionStore'

import { deleteExpiredRuns as deleteRuns } from '../cms/runRetention'
import type { PublishedReach } from '../cms/tools/suggestionStores'

/*
 * The run log's published reads on real Payload, for its `*.payload.test.ts` files (#1874): the
 * suggestion store each area binds (`payloadSuggestions`), cut to its `published` reads as
 * `publishedOf` cuts it. Those reads depend on the collection alone, so this store's own mapping is
 * never used; the areas' bindings are theirs, and this module may not import them. The keeper
 * hooks those tests also run are the ones `payload.config.ts` binds.
 */

/** The published reads of one collection's store, and nothing else of it. */
const publishedReadsOf = (collection: 'events' | 'posts') => {
  const notForTheRunLog = (): never => {
    throw new Error('The run log only reads what is published.')
  }
  const store = payloadSuggestions<SuggestedItem, PostDraft, PostChanges>({
    collection,
    toStored: notForTheRunLog,
    toDraft: notForTheRunLog,
    toStoredChanges: notForTheRunLog,
  })
  return (req: PayloadRequest) => {
    const { fromRuns, among } = store(req).published
    return { fromRuns, among }
  }
}

export const publishedOnPayload: PublishedReach = {
  events: publishedReadsOf('events'),
  posts: publishedReadsOf('posts'),
}

/** The retention task's deletion on these reads, at the time given. */
export const deleteExpiredRuns = (req: PayloadRequest, now?: number) =>
  deleteRuns(req, publishedOnPayload, now)
