import type { PayloadRequest } from 'payload'

import type { PostChanges, PostDraft, SuggestedPost } from '@/platform/lib'
import { toStoredDay } from '@/platform/payload/storedDay'
import { payloadSuggestions } from '@/platform/payload/suggestionStore'
import {
  objectOf,
  sharedChanges,
  sharedDraft,
  sharedStored,
  textOf,
} from '@/platform/payload/suggestionFields'

import { toDay } from '../domain/current'
import type { PostSuggestions } from '../domain/ports'

/*
 * News's binding of the suggestion store (decision 0026 §3.2, #1871): how a suggested post maps
 * onto the `posts` collection, in one place. A post's card text and its link-preview text are
 * both its search-engine description, its cover is its hero image, and its link-preview picture
 * is the search-engine image; a new suggestion gets its category's picture as both. Its last
 * current day (#1817) is its "Current until" day.
 */

/** The post's last current day as the admin panel stores it, or none. */
const toActiveUntil = (day: string | null | undefined) => (day ? toStoredDay(day) : null)

export const postSuggestions: (req: PayloadRequest) => PostSuggestions = payloadSuggestions<
  SuggestedPost,
  PostDraft,
  PostChanges
>({
  collection: 'posts',

  toStored(suggestion) {
    const shared = sharedStored(suggestion)
    if (shared === null) return null
    return {
      ...shared,
      meta: { description: suggestion.summary, image: shared.heroImage },
      activeUntil: toActiveUntil(suggestion.currentUntil),
    }
  },

  toDraft(doc) {
    const description = textOf(objectOf(doc.meta).description) ?? ''
    return {
      ...sharedDraft(doc),
      summary: description,
      previewSummary: description,
      currentUntil: toDay(textOf(doc.activeUntil)),
    }
  },

  toStoredChanges(changes, latest) {
    // The card and the link preview read the same text; the card's wins when both are named
    const description = changes.summary ?? changes.previewSummary
    return sharedChanges(changes, latest, {
      data:
        changes.currentUntil === undefined
          ? {}
          : { activeUntil: toActiveUntil(changes.currentUntil) },
      meta: description === undefined ? {} : { description },
    })
  },
})
