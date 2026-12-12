import type { Payload } from 'payload'

import type { CategoryStore } from '@/platform/lib/categorized'

import { toItemId, toStoredId } from './storedId'

/*
 * The categorized trait's store on Payload (decision 0026 §1.7, #1778): the one place an area's
 * reads of the shared categories reach their table. Visitor reads only (`overrideAccess: false`),
 * the slug and title alone. The area's adapter hands it its Payload, so this kit needs no config.
 * Ids cross as the kernel's opaque text (`storedId.ts`, #1826); one that is no stored id finds nothing.
 */

/** The categories store over the Payload `connect` resolves to. */
export function payloadCategoryStore(connect: () => Promise<Payload>): CategoryStore {
  return {
    async findByIds(ids) {
      const stored = ids.flatMap((id) => toStoredId(id) ?? [])
      if (stored.length === 0) return []
      const payload = await connect()
      const { docs } = await payload.find({
        collection: 'categories',
        depth: 0,
        pagination: false,
        overrideAccess: false,
        where: { id: { in: stored } },
        select: { title: true, slug: true },
      })
      return docs.map(({ id, slug, title }) => ({
        id: toItemId(id),
        slug: slug ?? '',
        title: title ?? '',
      }))
    },

    // One indexed read, so a public action can look a slug up without listing every category
    async findIdBySlug(slug) {
      const payload = await connect()
      const { docs } = await payload.find({
        collection: 'categories',
        depth: 0,
        limit: 1,
        pagination: false,
        overrideAccess: false,
        where: { slug: { equals: slug } },
        select: { slug: true },
      })
      const found = docs[0]
      return found ? toItemId(found.id) : null
    },
  }
}
