import type { PayloadRequest } from 'payload'

import { contentKey, type ContentChanged, type ContentKind } from '@/platform/lib'
import { documentHref } from '@/platform/payload/documentHref'
import { expireCacheTag } from '@/platform/payload/expireCacheTag'
import { redirectRecords } from '@/platform/payload/redirectRecords'
import { toStoredId } from '@/platform/payload/storedId'

import type { AddressStore } from '../domain/addressStore'
import { documentCacheTag, REDIRECTS_CACHE_TAG } from '../domain/cacheTags'
import { rememberOldAddress } from '../domain/rememberOldAddress'

/** A kind of content with its own address, and the collection that stores it. */
export type AddressedKind = { kind: ContentKind; collection: 'pages' | 'posts' | 'events' }

const isRequest = (value: unknown): value is PayloadRequest =>
  typeof value === 'object' && value !== null && 'payload' in value

/** The redirects as the rule keeps them: in the save's own request, with the caches kept fresh. */
const storeIn = (req: PayloadRequest): AddressStore => ({
  ...redirectRecords(req),
  forgetCached({ kind, id }, redirectsChanged) {
    // The cached look-up of the item must not still hold the address it just left
    expireCacheTag(documentCacheTag(kind, id))
    if (redirectsChanged) expireCacheTag(REDIRECTS_CACHE_TAG)
  },
})

/**
 * The listener that keeps shared and bookmarked links working when a published page, post or
 * event is renamed (#838): it hands the rename to the domain rule, with the redirects stored in
 * the save's own request. The hooks only announce; `payload.config.ts` joins this to the
 * announcement and names the addressed kinds, since site imports no other module (0008).
 */
export function rememberOldAddresses(kinds: AddressedKind[]): ContentChanged {
  const collections = new Map(kinds.map(({ kind, collection }) => [contentKey(kind), collection]))

  return {
    async announce(change, request) {
      const collection = collections.get(contentKey(change))
      const id = toStoredId(change.itemId ?? '')
      if (!collection || change.previousId === undefined || id === null || !isRequest(request)) {
        return
      }
      await rememberOldAddress(
        {
          item: { kind: collection, id },
          address: documentHref(collection, change.id),
          earlierAddress: documentHref(collection, change.previousId),
        },
        storeIn(request),
      )
    },
  }
}
