import 'server-only'

import type { Event, EventsThisWeekBlock } from '@/payload-types'
import { toBandBackdrop } from '@/platform/payload/bandBackdrop'
import { toImageRef } from '@/platform/payload/imageRef'
import { toRichTextValue } from '@/platform/payload/richTextValue'
import { toItemId } from '@/platform/payload/storedId'

import { categoryTitle, type EventCategoryRef } from '../domain/categories'
import { toMapsHref } from '../domain/maps'
import { isAgendaUrl, isOfficialBody } from '../domain/officialMeetings'
import { eventPlace } from '../domain/place'
import {
  clampWhole,
  THIS_WEEK_LIMITS,
  type ThisWeekRequest,
  type WindowRowQuery,
} from '../domain/thisWeek'
import type { EventDetail, EventSummary } from '../domain/types'

/** The fields `toEventSummary` reads; queries for summaries select exactly these. */
export const SUMMARY_FIELDS = {
  title: true,
  slug: true,
  date: true,
  timeStart: true,
  timeEnd: true,
  cancelled: true,
  officialBody: true,
  categories: true,
  description: true,
  locationName: true,
  locationType: true,
  heroImage: true,
} as const

type SummaryDoc = Pick<Event, 'id' | keyof typeof SUMMARY_FIELDS>

/** The loaded categories; a category that is only an id (not loaded) is left out. */
function toCategories(values: Event['categories']): EventCategoryRef[] {
  return (values ?? []).flatMap((category) =>
    typeof category === 'object' && category !== null
      ? [{ id: toItemId(category.id), title: categoryTitle(category.title) }]
      : [],
  )
}

/** An event document as a card or list item shows it. */
export function toEventSummary(doc: SummaryDoc): EventSummary {
  return {
    id: toItemId(doc.id),
    slug: doc.slug,
    title: doc.title,
    date: doc.date,
    timeStart: doc.timeStart ?? null,
    timeEnd: doc.timeEnd ?? null,
    cancelled: doc.cancelled === true,
    officialBody: isOfficialBody(doc.officialBody) ? doc.officialBody : null,
    categories: toCategories(doc.categories),
    description: doc.description ?? null,
    locationName: doc.locationName ?? null,
    place: eventPlace({ locationType: doc.locationType ?? null, locationName: doc.locationName ?? null }),
    image: toImageRef(doc.heroImage),
  }
}

/** An event document as its own page shows it. */
export function toEventDetail(doc: Event): EventDetail {
  const locationAddress = doc.locationAddress ?? null
  const summary = toEventSummary(doc)
  return {
    ...summary,
    place: eventPlace({
      locationType: doc.locationType ?? null,
      locationName: summary.locationName,
      locationAddress,
    }),
    locationType: doc.locationType ?? null,
    locationAddress,
    mapsHref: toMapsHref(doc.mapsUrl ?? null, locationAddress),
    registrationUrl: doc.registrationUrl ?? null,
    // Only an official meeting has an agenda; a link left behind when the body was cleared, or
    // one stored before the field was checked, is dropped rather than shown
    agendaUrl: summary.officialBody && isAgendaUrl(doc.agendaUrl) ? doc.agendaUrl : null,
    content: toRichTextValue(doc.content),
    createdAt: doc.createdAt,
    publishedAt: doc.publishedAt ?? null,
    backdrop: toBandBackdrop(doc.backdrop),
    meta: {
      title: doc.meta?.title ?? null,
      description: doc.meta?.description ?? null,
      image: toImageRef(doc.meta?.image),
    },
  }
}

/** The stored "this week" block as the adapter reads it: its heading, days and rows (#617). */
export type StoredEventsThisWeekBlock = Pick<
  EventsThisWeekBlock,
  'id' | 'heading' | 'days' | 'rows'
>

type StoredRow = EventsThisWeekBlock['rows'][number]

/**
 * What a stored row asks for, with its limit kept within bounds, or `null` for a category row
 * whose category is gone or was never picked: it lists nothing, so it is hidden.
 */
export function toWindowRowQuery({ source, category, limit }: StoredRow): WindowRowQuery | null {
  const bounded = clampWhole(limit, THIS_WEEK_LIMITS.limit)
  if (source !== 'category') return { source, limit: bounded }
  const categoryId = typeof category === 'object' ? category?.id : category
  return typeof categoryId === 'number'
    ? { source, categoryId: toItemId(categoryId), limit: bounded }
    : null
}

/** The stored "this week" block as the use case asks it (#122): each row's query and category. */
export function toThisWeekRequest({
  id,
  heading,
  days,
  rows,
}: StoredEventsThisWeekBlock): ThisWeekRequest {
  return {
    id,
    heading,
    days,
    rows: (rows ?? []).map((row) => ({
      title: row.title,
      query: toWindowRowQuery(row),
      // A category row names its category when the category is loaded
      category:
        row.source === 'category' && typeof row.category === 'object' && row.category
          ? { slug: row.category.slug, title: row.category.title }
          : null,
    })),
  }
}
