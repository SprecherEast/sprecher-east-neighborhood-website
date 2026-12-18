import 'server-only'

import configPromise from '@payload-config'
import { getPayload } from 'payload'

import type { Redirect } from '@/payload-types'
import type { RedirectTarget } from '@/platform/payload/redirectRecords'
import { toItemId } from '@/platform/payload/storedId'

import {
  LINKED_ITEM_CONTENT_TYPES,
  type LinkedItemType,
  type RedirectDestination,
} from '../domain/redirect'

/** The content types the domain's kinds of item name. */
type LinkedContentType = (typeof LINKED_ITEM_CONTENT_TYPES)[LinkedItemType]

/**
 * The kind of item each collection a redirect may point at holds, from the one map in domain/.
 * Typed by the plugin's targets, so a target added to `REDIRECT_TARGETS` without a kind of item
 * fails to compile here instead of answering 404 (`data/documents.ts` checks the other way).
 */
const ITEM_TYPE_OF: Record<RedirectTarget, LinkedItemType> = Object.fromEntries(
  Object.entries(LINKED_ITEM_CONTENT_TYPES).map(([type, collection]) => [collection, type]),
) as Record<LinkedContentType, LinkedItemType>

/**
 * Where a stored redirect leads, by the editor's choice (`to.type`), so what the other field
 * still holds is never followed: the address typed in, or the item referenced, its id the core's.
 */
function toDestination(to: Redirect['to'] | undefined): RedirectDestination | null {
  if (to?.type === 'custom') return to.url ? { kind: 'address', address: to.url } : null

  const reference = to?.type === 'reference' ? to.reference : undefined
  const type = reference ? ITEM_TYPE_OF[reference.relationTo] : undefined
  if (!reference || !type) return null
  const { value } = reference
  return { kind: 'item', item: { type, id: toItemId(typeof value === 'number' ? value : value.id) } }
}

/**
 * Where the redirect that starts at `address` leads (`from` is unique), uncached: `server.ts`
 * caches it until a redirect is saved.
 */
export async function findRedirectFrom(address: string): Promise<RedirectDestination | null> {
  const payload = await getPayload({ config: configPromise })

  const { docs } = await payload.find({
    collection: 'redirects',
    where: { from: { equals: address } },
    // References stay IDs: the item is looked up as a visitor, so drafts stay hidden
    depth: 0,
    limit: 1,
    pagination: false,
    // Redirects are admin-only in the admin panel; the site still has to read them to follow them
    overrideAccess: true,
  })

  return toDestination(docs[0]?.to)
}
