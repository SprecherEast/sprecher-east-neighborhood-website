import type { Payload } from 'payload'

import { documentHref } from '@/platform/lib/documentHref'
import { toStoredId } from '@/platform/payload/storedId'

import type { SiteDocuments } from '../../domain/publisherPorts'

/** The collections an editor's link to one of the site's own documents can name (`defaultLexical`). */
const LINKABLE = ['pages', 'posts'] as const
const isLinkable = (collection: string): collection is (typeof LINKABLE)[number] =>
  (LINKABLE as readonly string[]).includes(collection)

/**
 * The site itself for the publisher's link check (#1976): its public address, given at the edge,
 * and the path a published page or post is served at (`documentHref`), read as the live row a
 * visitor reads, past access. An id that is no stored id, a collection a link can't name, a
 * document that is not stored or not published, has none. A read that fails throws, so the review
 * waits for a later pass.
 */
export function payloadSiteDocuments(payload: Payload, origin: string): SiteDocuments {
  return {
    origin,
    async publishedPath(collection, id) {
      const stored = toStoredId(id)
      if (stored === null || !isLinkable(collection)) return null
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
    },
  }
}
