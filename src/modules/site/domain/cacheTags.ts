import type { ItemId } from '@/platform/lib/itemId'

import { LINKED_ITEM_CONTENT_TYPES, type LinkedItem } from './redirect'

// The cache tags of what the site module reads through Next's data cache. Each is written once:
// the read that caches under it and the hook that expires it use the same name.

/** The tag of a cached global (`global_header`, `global_footer`). */
export const globalCacheTag = (slug: 'header' | 'footer'): string => `global_${slug}`

/** The tag of the cached list of redirects. */
export const REDIRECTS_CACHE_TAG = 'redirects'

/** The tag of the cached pages sitemap. */
export const PAGES_SITEMAP_CACHE_TAG = 'pages-sitemap'

/** The tag of a cached page, post or event a redirect points at, by its stored id. */
export const documentCacheTag = (collection: string, id: number | ItemId): string =>
  `${collection}_${id}`

/** The same tag for an item a redirect leads to, so taking an address expires its look-up. */
export const linkedItemCacheTag = ({ type, id }: LinkedItem): string =>
  documentCacheTag(LINKED_ITEM_CONTENT_TYPES[type], id)

/**
 * How long, in seconds, a cached redirect look-up is kept at most. A save expires its tag inside
 * its transaction, before the change is committed, and Payload offers no hook after the commit; a
 * visit in that moment could cache the old answer, so this bounds how long it can last (#838).
 */
export const LOOKUP_CACHE_SECONDS = 600
