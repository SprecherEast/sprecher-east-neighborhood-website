import 'server-only'

import configPromise from '@payload-config'
import { getPayload } from 'payload'

import type { ItemId } from '@/platform/lib/itemId'
import { safeDocumentHref } from '@/platform/lib/documentHref'
import { findVisibleSlug } from '@/platform/payload/visibleSlug'

/**
 * The address of the page with `id`, as a visitor may see it: access rules apply, so a draft or a
 * page the visitor can't read gives `null` instead of leaking through a redirect, and so does a
 * slug that isn't one safe part of an address. The posts and events a redirect leads to are
 * News' and Events' to read, not this area's (#1919). Uncached: `server.ts` caches it under the
 * item's tag, which taking an address expires.
 */
export async function getPageAddress(id: ItemId): Promise<string | null> {
  const slug = await findVisibleSlug(await getPayload({ config: configPromise }), 'pages', id)
  return safeDocumentHref('pages', slug)
}
