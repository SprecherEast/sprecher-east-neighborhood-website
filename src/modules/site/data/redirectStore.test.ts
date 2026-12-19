import type { Payload } from 'payload'
import { vi } from 'vitest'

import { isAddressSegment } from '@/platform/lib'
import { documentHref } from '@/platform/lib/documentHref'
import { bootPayload, NO_REVALIDATE, paragraph } from '@/platform/payload/testing/inMemoryPayload'
import { toItemId, toStoredId } from '@/platform/payload/storedId'

import type { ItemAddresses } from '../domain/ports'
import { LINKED_ITEM_CONTENT_TYPES, type LinkedItem } from '../domain/redirect'
import {
  describeRedirectStoreContract,
  notSeeded,
  type RedirectStoreHarness,
  type SeedDestination,
  type SeedItem,
} from '../testing/redirectStoreContract'

/**
 * The Payload adapter against the redirect store's contract, on in-memory SQLite, through the
 * real config: a rename is a published save with a new slug, so the site's listener leaves its
 * redirect (#838). An unsafe slug is written past validation, as data from before the check; a
 * redirect that leads nowhere likewise; a deleted item is deleted once the redirects are saved.
 */

// A save refreshes the site's pages, which needs Next.js; here it only records the call
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))

const COLLECTIONS = ['redirects', ...Object.values(LINKED_ITEM_CONTENT_TYPES)] as const

async function payloadHarness(): Promise<RedirectStoreHarness> {
  const { payload }: { payload: Payload } = await bootPayload()
  // Loaded after Payload boots: the config reads its environment when it is imported
  const { redirects, pageAddresses } = (await import('./adapter')).sitePagesAdapter
  // Posts and events are News' and Events' to read, and the app shell joins them to this area's
  // pages (#1919); a module can't import another, so this stands in for them, read as a visitor
  // does. Their own lookups are held to the same rule by their own contracts.
  const itemAddresses: ItemAddresses = {
    async addressOf({ type, id }) {
      if (type === 'page') return pageAddresses.addressOf(id)
      const collection = LINKED_ITEM_CONTENT_TYPES[type]
      const stored = toStoredId(id)
      if (stored === null) return null
      const item = await payload.findByID({
        collection,
        id: stored,
        depth: 0,
        overrideAccess: false,
        disableErrors: true,
      })
      return isAddressSegment(item?.slug) ? documentHref(collection, item.slug) : null
    },
  }
  const write = { overrideAccess: true }

  /** The item saved at `slug`: published, or a draft never published. */
  const save = async ({ type }: SeedItem, slug: string, published: boolean) => {
    const _status = published ? ('published' as const) : ('draft' as const)
    const title = `${type} ${slug}`
    if (type === 'page') {
      const data = { title, slug, hero: { type: 'none' as const }, layout: [{ blockType: 'cta' as const }] }
      return (await payload.create({ collection: 'pages', data: { ...data, _status }, ...write })).id
    }
    if (type === 'post') {
      const data = { title, slug, content: paragraph('Join us.'), _status }
      return (await payload.create({ collection: 'posts', data, ...write })).id
    }
    const data = { title, slug, date: '2026-12-20', _status }
    return (await payload.create({ collection: 'events', data, ...write })).id
  }

  return {
    async seed({ items = {}, redirects: seeded = [] }) {
      for (const collection of COLLECTIONS) {
        const all = { where: { id: { exists: true } }, context: NO_REVALIDATE }
        await payload.delete({ collection, ...all, ...write })
      }

      const linked = new Map<string, LinkedItem & { stored: number }>()
      for (const [name, item] of Object.entries(items)) {
        const { type, slug, renamedFrom = [], state = 'published' } = item
        const collection = LINKED_ITEM_CONTENT_TYPES[type]
        // Saved at its first safe slug, then renamed through the rest
        const [first = `${name}-safe`, ...later] = [...renamedFrom, slug].filter(isAddressSegment)
        const stored = await save(item, first, state !== 'draft')
        // Each rename a published save, as an editor makes it, so the listener runs
        for (const at of later) {
          const data = { slug: at, _status: 'published' as const }
          await payload.update({ collection, id: stored, data, ...write })
        }
        // A slug from before the check, which validation now refuses, written past it
        if (!isAddressSegment(slug)) await payload.db.updateOne({ collection, id: stored, data: { slug } })
        linked.set(name, { type, id: toItemId(stored), stored })
      }

      const itemOf = (name: string) => {
        const item = linked.get(name)
        if (!item) throw notSeeded(name)
        return { type: item.type, id: item.id }
      }
      const field = (to: SeedDestination) => {
        if ('address' in to) return { url: to.address }
        const { type, stored } = linked.get(to.item) ?? {}
        if (!type || stored === undefined) throw notSeeded(to.item)
        return { reference: { relationTo: LINKED_ITEM_CONTENT_TYPES[type], value: stored } }
      }

      for (const { from, to, leftover } of seeded) {
        if (!to) {
          // A redirect that leads nowhere, which the form refuses, written past it
          await payload.db.create({ collection: 'redirects', data: { from, to: {} } })
          continue
        }
        const type = 'address' in to ? ('custom' as const) : ('reference' as const)
        const data = { from, to: { type, ...(leftover && field(leftover)), ...field(to) } }
        await payload.create({ collection: 'redirects', data, context: NO_REVALIDATE, ...write })
      }

      // Deleted after the redirects are saved, as an editor deleting an item a redirect names
      for (const [name, { state }] of Object.entries(items)) {
        const item = linked.get(name)
        if (state !== 'deleted' || !item) continue
        const collection = LINKED_ITEM_CONTENT_TYPES[item.type]
        await payload.delete({ collection, id: item.stored, context: NO_REVALIDATE, ...write })
      }

      return { redirects, itemAddresses, itemOf }
    },
  }
}

describeRedirectStoreContract('the Payload adapter', payloadHarness)
