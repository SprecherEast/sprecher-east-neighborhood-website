import type { PayloadRequest } from 'payload'

import { contentKey, isAddressSegment, type ContentChanged, type ContentKind } from '@/platform/lib'
import { documentHref } from '@/platform/payload/documentHref'
import { expireCacheTag } from '@/platform/payload/expireCacheTag'
import { redirectRecords, type RedirectTarget } from '@/platform/payload/redirectRecords'
import { toStoredId } from '@/platform/payload/storedId'

import type { AddressStore } from '../domain/addressStore'
import { documentCacheTag, REDIRECTS_CACHE_TAG } from '../domain/cacheTags'
import { rememberOldAddress } from '../domain/rememberOldAddress'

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
 * event takes an address, on its first publish or a rename (#838): it hands the change to the
 * domain rule, with the redirects stored in the save's own request. A slug that isn't one safe
 * part of an address is refused, so no redirect can lead off the site. The hooks only announce;
 * `payload.config.ts` joins this to the announcement and names the kind each redirect target
 * holds, since site imports no other module (0008).
 */
export function rememberOldAddresses(kinds: Record<RedirectTarget, ContentKind>): ContentChanged {
  const collections = new Map(
    Object.entries(kinds).map(([collection, kind]) => [
      contentKey(kind),
      collection as RedirectTarget,
    ]),
  )

  return {
    async announce(change, request) {
      const collection = collections.get(contentKey(change))
      const id = toStoredId(change.itemId ?? '')
      const { previousId } = change
      const safe =
        isAddressSegment(change.id) && (previousId === undefined || isAddressSegment(previousId))
      if (!collection || id === null || !safe || !isRequest(request)) return
      await rememberOldAddress(
        {
          item: { kind: collection, id },
          address: documentHref(collection, change.id),
          ...(previousId !== undefined && {
            earlierAddress: documentHref(collection, previousId),
          }),
        },
        storeIn(request),
      )
    },
  }
}
