import 'server-only'

import configPromise from '@payload-config'
import { getPayload } from 'payload'

import { isAddressSegment } from '@/platform/lib'
import { documentHref } from '@/platform/lib/documentHref'
import type { RedirectTarget } from '@/platform/payload/redirectRecords'
import { toStoredId } from '@/platform/payload/storedId'

import { LINKED_ITEM_CONTENT_TYPES, type LinkedItem } from '../domain/redirect'

/**
 * The address of the page, post or event a redirect leads to, as a visitor may see it: access
 * rules apply, so a draft or an item the visitor can't read gives `null` instead of leaking
 * through a redirect, and so does a slug that isn't one safe part of an address. Uncached:
 * `server.ts` caches it under the item's tag, which taking an address expires.
 */
export async function getItemAddress({ type, id }: LinkedItem): Promise<string | null> {
  const storedId = toStoredId(id)
  if (storedId === null) return null
  // One the plugin offers: a kind of item added to the domain alone fails to compile here
  const collection: RedirectTarget = LINKED_ITEM_CONTENT_TYPES[type]
  const payload = await getPayload({ config: configPromise })

  const item = await payload.findByID({
    collection,
    id: storedId,
    depth: 0,
    overrideAccess: false,
    disableErrors: true,
  })

  return isAddressSegment(item?.slug) ? documentHref(collection, item.slug) : null
}
