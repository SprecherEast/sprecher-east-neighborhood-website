import type { Payload, Where } from 'payload'

import { readLineage, type CategoryStore } from '@/platform/lib/categorized'
import { relationId } from '@/platform/lib/relationId'

import { toItemId, toStoredId } from './storedId'

/*
 * The categorized trait's store on Payload (decision 0026 §1.7, #1778): the one place an area's
 * reads of the shared categories reach their table. Visitor reads only (`overrideAccess: false`),
 * each selecting only what it gives: the slug and title, or the parent and default image (#1932).
 * The area's adapter hands it its Payload, so this kit needs no config. Ids cross as the kernel's
 * opaque text (`storedId.ts`, #1826); one that is no stored id finds nothing.
 */

/** What every read shares: the categories, unpopulated, as a visitor sees them. */
const VISITOR_READ = {
  collection: 'categories',
  depth: 0,
  pagination: false,
  overrideAccess: false,
} as const

/** The categories store over the Payload `connect` resolves to. */
export function payloadCategoryStore(connect: () => Promise<Payload>): CategoryStore {
  /** The categories matching `where`, with their slug and title. */
  const findEntries = async (where: Where) => {
    const payload = await connect()
    const { docs } = await payload.find({
      ...VISITOR_READ,
      where,
      select: { title: true, slug: true },
    })
    return docs.map(({ id, slug, title }) => ({
      id: toItemId(id),
      slug: slug ?? '',
      title: title ?? '',
    }))
  }

  return {
    async findByIds(ids) {
      const stored = ids.flatMap((id) => toStoredId(id) ?? [])
      return stored.length === 0 ? [] : findEntries({ id: { in: stored } })
    },

    // One indexed read, so a public action can look a slug up without listing every category
    async findIdBySlug(slug) {
      const payload = await connect()
      const { docs } = await payload.find({
        ...VISITOR_READ,
        limit: 1,
        where: { slug: { equals: slug } },
        select: { slug: true },
      })
      const found = docs[0]
      return found ? toItemId(found.id) : null
    },

    async findBySlugs(slugs) {
      return slugs.length === 0 ? [] : findEntries({ slug: { in: [...slugs] } })
    },

    // A level of parents per read, as the kernel's walk asks for them
    async findLineage(ids) {
      return readLineage(ids, async (level) => {
        const stored = level.flatMap((id) => toStoredId(id) ?? [])
        if (stored.length === 0) return []
        const payload = await connect()
        const { docs } = await payload.find({
          ...VISITOR_READ,
          where: { id: { in: stored } },
          select: { parent: true, defaultImage: true },
        })
        return docs.map(({ id, parent, defaultImage }) => {
          const parentId = relationId(parent)
          const pictureId = relationId(defaultImage)
          return {
            id: toItemId(id),
            parentId: parentId === null ? null : toItemId(parentId),
            defaultPicture: pictureId === null ? null : toItemId(pictureId),
          }
        })
      })
    },
  }
}
