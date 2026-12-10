import 'server-only'

import configPromise from '@payload-config'
import { getPayload } from 'payload'

import type { ItemId } from '@/platform/lib'
import { toItemId } from '@/platform/payload/storedId'

import type { EventListing } from '../domain/ports'
import { inListing } from './listing'

/*
 * The filter row's input on Payload (#122): each event's category ids. Events share the category
 * tree with posts (#362); it belongs to the shared content base (decision 0026 §1.7), so the
 * categories themselves are read through its store (`payloadCategoryStore`, bound in `adapter.ts`),
 * never queried here (#1778).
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
}: EventListing): Promise<ItemId[][]> {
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
      toItemId(typeof category === 'object' ? category.id : category),
    ),
  )
}
