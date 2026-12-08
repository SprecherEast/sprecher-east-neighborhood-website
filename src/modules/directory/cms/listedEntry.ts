import type { CollectionConfig } from 'payload'

import type { ContentChanged, ContentKind } from '@/platform/lib'
import { announceEveryChange } from '@/platform/payload/contentChangeHooks'
import { populatePublishedAt } from '@/platform/payload/populatePublishedAt'

/**
 * What the FAQ and resources collections share: plain drafts, a publish date set on save, and
 * every save or delete announced through the Content changed port, since each lists on one page.
 */
export function listedEntry(
  contentChanged: ContentChanged,
  kind: ContentKind,
): Pick<CollectionConfig, 'hooks' | 'versions'> {
  return {
    hooks: { ...announceEveryChange(contentChanged, kind), beforeChange: [populatePublishedAt] },
    versions: { drafts: true },
  }
}
