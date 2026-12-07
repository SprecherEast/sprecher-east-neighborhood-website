import 'server-only'

import configPromise from '@payload-config'
import { getPayload } from 'payload'

import { OFFICIAL_BODIES } from '../domain/officialMeetings'
import type { EventWindow } from '../domain/ports'
import type { EventSummary } from '../domain/types'
import { inListing } from './listing'
import { SUMMARY_FIELDS, toEventSummary } from './mappers'

const OFFICIAL_BODY_VALUES = OFFICIAL_BODIES.map(({ value }) => value)

/**
 * One row's events: published events dated from `from` up to, not including, `until`, soonest
 * first, at most `limit`; official meetings only for `official`, and only category `categoryId`'s
 * events for `category`. It uses the listing's own filter (`inListing`), so a row never shows what
 * /events wouldn't; cancelled events stay, with their label.
 */
export async function findEventsInWindow(query: EventWindow): Promise<EventSummary[]> {
  const { from, until, source, limit } = query
  const categoryId = query.source === 'category' ? query.categoryId : undefined
  const payload = await getPayload({ config: configPromise })

  const { docs } = await payload.find({
    collection: 'events',
    depth: 1,
    limit,
    sort: ['date', 'id'],
    overrideAccess: false,
    where: {
      and: [
        inListing('upcoming', from, categoryId),
        { date: { less_than: until } },
        // A known body, as `isOfficialBody` reads it, so the row and the card's label agree
        ...(source === 'official' ? [{ officialBody: { in: OFFICIAL_BODY_VALUES } }] : []),
      ],
    },
    select: SUMMARY_FIELDS,
  })

  return docs.map(toEventSummary)
}
