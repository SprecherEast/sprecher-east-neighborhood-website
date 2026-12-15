import type { Payload } from 'payload'

import { documentHref } from '@/platform/lib/documentHref'
import { toStoredId } from './storedId'

/** The collections an editor's link to one of the site's own documents can name (`defaultLexical`). */
export const LINKED_COLLECTIONS = ['pages', 'posts'] as const

type LinkedCollection = (typeof LINKED_COLLECTIONS)[number]

const isLinked = (collection: string): collection is LinkedCollection =>
  (LINKED_COLLECTIONS as readonly string[]).includes(collection)

/**
 * The path a linked page or post is served at (`documentHref`), read as the live row a visitor
 * reads, past access (#1976). An id that is no stored id, a collection a link can't name, a
 * document that is not stored or not published, has none. A read that fails throws.
 */
export async function publishedDocumentPath(
  payload: Payload,
  collection: string,
  id: string,
): Promise<string | null> {
  const stored = toStoredId(id)
  if (stored === null || !isLinked(collection)) return null
  const { docs } = await payload.find({
    collection,
    where: { and: [{ id: { equals: stored } }, { _status: { equals: 'published' } }] },
    select: { slug: true },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  const slug = docs[0]?.slug
  return typeof slug === 'string' && slug !== '' ? documentHref(collection, slug) : null
}
