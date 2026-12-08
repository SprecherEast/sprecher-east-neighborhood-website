import 'server-only'

import configPromise from '@payload-config'
import { getPayload } from 'payload'

import { cursorAfterLast, parseCursor, type FeedMore, type FeedPage } from '@/platform/lib'
import { afterCursor, keysetSort } from '@/platform/payload/keyset'
import { PUBLISHED } from '@/platform/payload/published'

import type { EventBookmark } from '../domain/bookmark'
import type { EventListing } from '../domain/ports'
import { EVENT_SCOPE_ORDER } from '../domain/scope'
import type { EventDetail, EventSitemapEntry, EventSummary } from '../domain/types'
import { inListing } from './listing'
import { SUMMARY_FIELDS, toEventDetail, toEventSummary } from './mappers'
import { inScope } from './scope'

/*
 * The Events read port's queries on Payload (decision 0026 §3.2): only published events, read
 * with the visitor's access (`overrideAccess: false`), the one exception being the editor's
 * preview (`findEventDraftBySlug`).
 */

/**
 * One page of a listing, sorted by date with the id as tie-break (#125), so equal dates keep one
 * order across pages: page `page`, or the page after `after`. With `categoryId`, only the events
 * in that category (#122).
 */
async function findListingPage(
  { scope, today, categoryId }: EventListing,
  { limit, page, after }: { limit: number; page?: number; after?: EventBookmark },
) {
  const payload = await getPayload({ config: configPromise })
  const order = EVENT_SCOPE_ORDER[scope]
  const where = inListing(scope, today, categoryId)
  const cursor = after === undefined ? null : parseCursor(after)
  if (after !== undefined && cursor === null) throw new Error('Not a bookmark of this store')

  const result = await payload.find({
    collection: 'events',
    depth: 1,
    limit,
    page,
    sort: keysetSort('date', order),
    overrideAccess: false,
    where: cursor ? { and: [where, afterCursor('date', order, cursor)] } : where,
    select: SUMMARY_FIELDS,
  })

  return {
    ...result,
    docs: result.docs.map(toEventSummary),
    nextCursor: cursorAfterLast(result.docs, (doc) => doc.date, result.hasNextPage),
  }
}

/** One numbered page of a listing, for the first page and the no-JavaScript pages. */
export async function findEventPage({
  page,
  limit,
  ...listing
}: EventListing & { page: number; limit: number }): Promise<FeedPage<EventSummary>> {
  const result = await findListingPage(listing, { page, limit })

  return {
    docs: result.docs,
    page: result.page ?? page,
    totalPages: result.totalPages,
    totalDocs: result.totalDocs,
    limit,
    nextCursor: result.nextCursor,
  }
}

/**
 * The events of a listing after the bookmark `after` ("Load more"). Asking for what comes after
 * the last item shown, not for page n, means an item removed in between skips nothing (#125).
 */
export async function findEventsAfter({
  after,
  limit,
  ...listing
}: EventListing & { after: EventBookmark; limit: number }): Promise<FeedMore<EventSummary>> {
  const payload = await getPayload({ config: configPromise })
  const [result, total] = await Promise.all([
    findListingPage(listing, { after, limit }),
    payload.count({
      collection: 'events',
      overrideAccess: false,
      where: inListing(listing.scope, listing.today, listing.categoryId),
    }),
  ])

  return { docs: result.docs, nextCursor: result.nextCursor, totalDocs: total.totalDocs }
}

/** The next published upcoming events, soonest first (id as tie-break), leaving out `excludeId`. */
export async function findUpcomingEvents({
  today,
  limit,
  excludeId,
}: {
  today: string
  limit: number
  excludeId?: number
}): Promise<EventSummary[]> {
  const payload = await getPayload({ config: configPromise })

  const result = await payload.find({
    collection: 'events',
    depth: 1,
    limit,
    sort: keysetSort('date', 'asc'),
    overrideAccess: false,
    where: {
      and: [
        PUBLISHED,
        inScope('upcoming', today),
        ...(excludeId === undefined ? [] : [{ id: { not_equals: excludeId } }]),
      ],
    },
    select: SUMMARY_FIELDS,
  })

  return result.docs.map(toEventSummary)
}

/** The event at `slug`: its latest draft, read past access control, or only what a visitor may see. */
async function findBySlug(slug: string, draft: boolean): Promise<EventDetail | null> {
  const payload = await getPayload({ config: configPromise })

  const result = await payload.find({
    collection: 'events',
    draft,
    limit: 1,
    overrideAccess: draft,
    pagination: false,
    where: { slug: { equals: slug } },
  })

  const doc = result.docs[0]
  return doc ? toEventDetail(doc) : null
}

/** The published event at `slug`, or `null`. */
export function getEventBySlug(slug: string): Promise<EventDetail | null> {
  return findBySlug(slug, false)
}

/**
 * Editor preview (draft mode): the latest draft of the event at `slug`, read past access control.
 * Not part of the port, whose events are a visitor's; only the composition root reaches it, when
 * Next.js says the request is a preview.
 */
export function findEventDraftBySlug(slug: string): Promise<EventDetail | null> {
  return findBySlug(slug, true)
}

/** Every published event's slug and last edit. */
export async function listEventSlugs(): Promise<EventSitemapEntry[]> {
  const payload = await getPayload({ config: configPromise })

  const result = await payload.find({
    collection: 'events',
    draft: false,
    depth: 0,
    limit: 1000,
    pagination: false,
    overrideAccess: false,
    where: PUBLISHED,
    select: { slug: true, updatedAt: true },
  })

  return result.docs.map(({ slug, updatedAt }) => ({ slug, updatedAt }))
}
