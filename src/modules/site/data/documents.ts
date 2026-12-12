import 'server-only'

import configPromise from '@payload-config'
import { unstable_cache } from 'next/cache'
import { getPayload } from 'payload'

import type { RedirectTarget } from '@/platform/payload/redirectRecords'

import { documentCacheTag, LOOKUP_CACHE_SECONDS } from '../domain/cacheTags'

/**
 * A page, post or event by ID, as a visitor may see it: access rules apply, so a draft or a document the
 * visitor can't read comes back as null instead of leaking through a redirect. Cached for
 * `LOOKUP_CACHE_SECONDS`.
 */
export const getDocumentById = <T extends RedirectTarget>(collection: T, id: number) =>
  unstable_cache(
    async () => {
      const payload = await getPayload({ config: configPromise })

      return payload.findByID({
        collection,
        id,
        depth: 0,
        overrideAccess: false,
        disableErrors: true,
      })
    },
    [collection, String(id)],
    {
      tags: [documentCacheTag(collection, id)],
      // Taking an address expires the tag (`rememberOldAddresses`); other edits show up in time
      revalidate: LOOKUP_CACHE_SECONDS,
    },
  )()
