import type { PayloadRequest } from 'payload'

import type { PostChanges, PostDraft, SuggestedPost } from '@/platform/lib'
import { payloadSuggestions } from '@/platform/payload/suggestionStore'
import {
  objectOf,
  sharedChanges,
  sharedDraft,
  sharedStored,
  textOf,
} from '@/platform/payload/suggestionFields'

import type { PostSuggestions } from '../domain/ports'

/*
 * News's binding of the suggestion store (decision 0026 §3.2, #1871): how a suggested post maps
 * onto the `posts` collection, in one place. A post's card text and its link-preview text are
 * both its search-engine description, its cover is its hero image, and its link-preview picture
 * is the search-engine image; a new suggestion gets its category's picture as both. Its last
 * current day (#1817) is its "Current until" day.
 */

/** A `YYYY-MM-DD` day as the admin's day-only picker stores it, noon UTC on that day, or none. */
const toStoredDay = (day: string | null | undefined) => (day ? `${day}T12:00:00.000Z` : null)

/** The day stored that way, as a calendar day again, or none. */
const toDay = (stored: unknown) => textOf(stored)?.slice(0, 10) || null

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
      activeUntil: toStoredDay(suggestion.currentUntil),
    }
  },

  toDraft(doc) {
    const description = textOf(objectOf(doc.meta).description) ?? ''
    return {
      ...sharedDraft(doc),
      summary: description,
      previewSummary: description,
      currentUntil: toDay(doc.activeUntil),
    }
  },

  toStoredChanges(changes, latest) {
    // The card and the link preview read the same text; the card's wins when both are named
    const description = changes.summary ?? changes.previewSummary
    return sharedChanges(changes, latest, {
      data:
        changes.currentUntil === undefined
          ? {}
          : { activeUntil: toStoredDay(changes.currentUntil) },
      meta: description === undefined ? {} : { description },
    })
  },
})
