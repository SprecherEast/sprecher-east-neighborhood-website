import type { Payload } from 'payload'

import { documentHref } from '@/platform/lib/documentHref'
import { toStoredId } from './storedId'

/** The collections an editor's link to one of the site's own documents can name (`defaultLexical`). */
export const LINKED_COLLECTIONS = ['pages', 'posts'] as const

type LinkedCollection = (typeof LINKED_COLLECTIONS)[number]

const isLinked = (collection: string): collection is LinkedCollection =>
  (LINKED_COLLECTIONS as readonly string[]).includes(collection)

/** The collections the site serves each published document of at its own path (`documentHref`). */
type ServedCollection = LinkedCollection | 'events'

/**
 * The path a published document of `collection` is served at, read as the live row a visitor reads,
 * past access. An id that is no stored id, a document that is not stored or not published, has
 * none. A read that fails throws.
 */
async function publishedPathIn(
  payload: Payload,
  collection: ServedCollection,
  id: string,
): Promise<string | null> {
  const stored = toStoredId(id)
  if (stored === null) return null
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
  return isLinked(collection) ? publishedPathIn(payload, collection, id) : null
}

/**
 * The path a published event or post is live at (`documentHref`), whichever a link can name: where
 * a neighbor opens an item the site's publisher put live (#1977). A draft, an id no item has, or
 * one that is no stored id, has none. A read that fails throws.
 */
export const publishedItemPath = (
  payload: Payload,
  collection: 'events' | 'posts',
  id: string,
): Promise<string | null> => publishedPathIn(payload, collection, id)
