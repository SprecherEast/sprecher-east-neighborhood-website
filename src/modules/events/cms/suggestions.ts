import type { PayloadRequest } from 'payload'

import {
  toEventLocationType,
  type EventChanges,
  type EventDraft,
  type SuggestedEvent,
} from '@/platform/lib'
import { payloadSuggestions } from '@/platform/payload/suggestionStore'
import {
  objectOf,
  sharedChanges,
  sharedDraft,
  sharedStored,
  textOf,
} from '@/platform/payload/suggestionFields'

import type { EventSuggestions } from '../domain/ports'

/*
 * Events's binding of the suggestion store (decision 0026 §3.2, #1871): how a suggested event maps
 * onto the `events` collection, in one place. An event's card text is its description and its
 * link-preview text its search-engine description; the day, the times, the place, the
 * registration link and how people take part are its own fields.
 */
export const eventSuggestions: (req: PayloadRequest) => EventSuggestions = payloadSuggestions<
  SuggestedEvent,
  EventDraft,
  EventChanges
>({
  collection: 'events',

  toStored(suggestion) {
    const shared = sharedStored(suggestion)
    if (shared === null) return null
    return {
      ...shared,
      description: suggestion.summary,
      date: suggestion.day,
      timeStart: suggestion.timeStart,
      timeEnd: suggestion.timeEnd,
      locationName: suggestion.venue || null,
      locationAddress: suggestion.address || null,
    }
  },

  toDraft(doc) {
    return {
      ...sharedDraft(doc),
      summary: textOf(doc.description) ?? '',
      previewSummary: textOf(objectOf(doc.meta).description),
      day: textOf(doc.date) ?? '',
      timeStart: textOf(doc.timeStart),
      timeEnd: textOf(doc.timeEnd),
      registrationUrl: textOf(doc.registrationUrl),
      locationType: toEventLocationType(doc.locationType),
    }
  },

  toStoredChanges(changes, latest) {
    return sharedChanges(changes, latest, {
      data: {
        ...(changes.summary !== undefined ? { description: changes.summary } : {}),
        ...(changes.day !== undefined ? { date: changes.day } : {}),
        ...(changes.timeStart !== undefined ? { timeStart: changes.timeStart } : {}),
        ...(changes.timeEnd !== undefined ? { timeEnd: changes.timeEnd } : {}),
        ...(changes.registrationUrl !== undefined
          ? { registrationUrl: changes.registrationUrl }
          : {}),
        ...(changes.locationType !== undefined ? { locationType: changes.locationType } : {}),
      },
      meta: changes.previewSummary !== undefined ? { description: changes.previewSummary } : {},
    })
  },
})
