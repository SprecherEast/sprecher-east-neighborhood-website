import 'server-only'

import configPromise from '@payload-config'
import { unstable_cache } from 'next/cache'
import { getPayload } from 'payload'

import type { Redirect } from '@/payload-types'

import { LOOKUP_CACHE_SECONDS, REDIRECTS_CACHE_TAG } from '../domain/cacheTags'

/**
 * Every redirect, cached together until one is saved, and for at most `LOOKUP_CACHE_SECONDS`, in
 * case a visit cached the list while a save was still being committed.
 */
export const listRedirects: () => Promise<Redirect[]> = unstable_cache(
  async () => {
    const payload = await getPayload({ config: configPromise })

    const { docs } = await payload.find({
      collection: 'redirects',
      // References stay IDs: the target is looked up as a visitor, so drafts stay hidden
      depth: 0,
      limit: 0,
      pagination: false,
      // Redirects are admin-only in the admin panel; the site still has to read them to follow them
      overrideAccess: true,
    })

    return docs
  },
  ['redirects'],
  { tags: [REDIRECTS_CACHE_TAG], revalidate: LOOKUP_CACHE_SECONDS },
)
