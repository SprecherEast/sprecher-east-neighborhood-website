import 'server-only'

import configPromise from '@payload-config'
import { getPayload } from 'payload'

import type { EventCategoryEntry, EventListing } from '../domain/ports'
import { inListing } from './listing'

/*
 * The filter row's inputs on Payload (#122). Events share the category tree with posts (#362); it
 * belongs to the shared content base (decision 0026 §1.7), which step 3 of the Events pilot (#1778)
 * reads through its own port.
 */

/**
 * Each published event in a listing, as its category ids: the listing's own filter (`inListing`),
 * so the counts match the lists. The listing is small (a neighborhood's events), and the ids alone
 * are read.
 */
export async function listCategoryIds({
  scope,
  today,
  categoryId,
}: EventListing): Promise<number[][]> {
  const payload = await getPayload({ config: configPromise })
  const { docs } = await payload.find({
    collection: 'events',
    depth: 0,
    pagination: false,
    overrideAccess: false,
    where: inListing(scope, today, categoryId),
    select: { categories: true },
  })
  return docs.map((doc) =>
    (doc.categories ?? []).map((category) =>
      typeof category === 'object' ? category.id : category,
    ),
  )
}

/** The categories with these ids. */
export async function findCategories(ids: readonly number[]): Promise<EventCategoryEntry[]> {
  if (ids.length === 0) return []
  const payload = await getPayload({ config: configPromise })
  const { docs } = await payload.find({
    collection: 'categories',
    depth: 0,
    pagination: false,
    overrideAccess: false,
    where: { id: { in: [...ids] } },
    select: { title: true, slug: true },
  })
  return docs.map(({ id, slug, title }) => ({ id, slug: slug ?? '', title: title ?? '' }))
}

/**
 * The id of the category with `slug`, or `null` when there is none: one indexed read, for the
 * "Load more" action, which must not rebuild the whole filter row on every click (#122).
 */
export async function findCategoryIdBySlug(slug: string): Promise<number | null> {
  const payload = await getPayload({ config: configPromise })
  const { docs } = await payload.find({
    collection: 'categories',
    depth: 0,
    limit: 1,
    pagination: false,
    overrideAccess: false,
    where: { slug: { equals: slug } },
    select: { slug: true },
  })
  return docs[0]?.id ?? null
}
