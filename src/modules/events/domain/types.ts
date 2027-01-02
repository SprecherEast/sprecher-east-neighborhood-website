import type {
  BandBackdrop,
  EventLocationType,
  ImageRef,
  ItemId,
  RichTextValue,
} from '@/platform/lib'

import type { EventCategoryRef } from './categories'
import type { OfficialBody } from './officialMeetings'
import type { EventPlace } from './place'

/** What an event card or list item shows. */
export type EventSummary = {
  /** The store's id, opaque (`ItemId`) */
  id: ItemId
  slug: string
  title: string
  /**
   * Day-only date: an instant on the event's day in UTC (the admin's date picker saves noon UTC;
   * imports and the seed may save midnight). Compared with `startOfToday()`, midnight UTC.
   */
  date: string
  /** Free text in site time, for example "6:00 PM" */
  timeStart: string | null
  timeEnd: string | null
  /** Called off: still listed, and marked as cancelled wherever it shows (#122) */
  cancelled: boolean
  /** Set for a public body's own meeting, marked "Official meeting" wherever it shows (#122) */
  officialBody: OfficialBody | null
  /** The loaded categories, in the order the editor set them */
  categories: EventCategoryRef[]
  description: string | null
  locationName: string | null
  /** The venue, "Online" or "Location to be confirmed": every event shows one (#873) */
  place: EventPlace
  image: ImageRef | null
}

/** Everything the event page shows, including its search-engine fields. */
export type EventDetail = EventSummary & {
  locationType: EventLocationType | null
  locationAddress: string | null
  /** "Open in Google Maps" link (`toMapsHref`) */
  mapsHref: string | null
  registrationUrl: string | null
  /** The official meeting's agenda, an `https://` link; null when the event isn't official */
  agendaUrl: string | null
  content: RichTextValue | null
  /** When the event was added and published (ISO): its timelines' dates are read from there (#2291) */
  createdAt: string
  publishedAt: string | null
  /** The photo behind the title band, one crop per screen size; `null` keeps the plain band (#1024) */
  backdrop: BandBackdrop | null
  meta: {
    title: string | null
    description: string | null
    image: ImageRef | null
  }
}

/** A published event's address and last edit, for static pages and the sitemap. */
export type EventSitemapEntry = {
  slug: string
  updatedAt: string
}
