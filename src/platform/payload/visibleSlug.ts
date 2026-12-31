import type { Payload } from 'payload'

import type { ItemId } from '@/platform/lib/itemId'

import type { RedirectTarget } from './redirectRecords'
import { toStoredId } from './storedId'

/**
 * The slug of the item with `id` as a visitor may read it: the stored-id check, then one read with
 * access rules applied, so a draft, an item taken back or one a visitor can't read gives `null`,
 * and so does an id that names no stored item. Each area's slug lookup over its own collection
 * (a redirect lands a visitor on it, #1919) is this one read.
 */
export async function findVisibleSlug(
  payload: Payload,
  collection: RedirectTarget,
  id: ItemId,
): Promise<string | null> {
  const storedId = toStoredId(id)
  if (storedId === null) return null

  const item = await payload.findByID({
    collection,
    id: storedId,
    depth: 0,
    overrideAccess: false,
    disableErrors: true,
    select: { slug: true },
  })

  return item?.slug ?? null
}
