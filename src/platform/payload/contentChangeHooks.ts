import type { CollectionAfterChangeHook, CollectionAfterDeleteHook, PayloadRequest } from 'payload'

import type { ContentChange, ContentChanged, ContentKind } from '@/platform/lib/contentChanged'

import { toItemId } from './storedId'

type Stored = { id?: number | string; slug?: string | null; _status?: string | null }

/** A collection's `afterChange` and `afterDelete` hooks that announce, to spread into its `hooks`. */
export type ContentChangeHooks = {
  afterChange: CollectionAfterChangeHook[]
  afterDelete: CollectionAfterDeleteHook[]
}

const isPublished = (doc?: Stored | null) => doc?._status === 'published'
const slugOf = (doc: Stored) => doc.slug ?? ''

// A save with `disableRevalidate` (the seed) announces nothing
const quiet = (req: PayloadRequest) => Boolean(req.context.disableRevalidate)

/** What a save changed for visitors: the published item, or the address it was taken from. */
function publishedChanges(
  kind: ContentKind,
  doc: Stored,
  previous?: Stored | null,
): ContentChange[] {
  const before = isPublished(previous) && previous ? slugOf(previous) : null
  if (!isPublished(doc)) return before === null ? [] : [{ ...kind, id: before }]
  const id = slugOf(doc)
  const renamed = before !== null && before !== id
  return [
    {
      ...kind,
      id,
      ...(renamed && { previousId: before, itemId: toItemId(doc.id ?? '') }),
    },
  ]
}

// The request goes along, so a listener that stores something does it in the save's transaction
async function announceAll(port: ContentChanged, req: PayloadRequest, changes: ContentChange[]) {
  for (const change of changes) {
    req.payload.logger.info(`Content changed: ${change.area} ${change.type} ${change.id}`)
    await port.announce(change, req)
  }
}

/**
 * Hooks for content with drafts and its own address (an event, a post, a page): a save announces
 * the item when it is published, or the address visitors knew when it was taken back to draft; a
 * draft that was never published announces nothing. A delete always announces its slug.
 */
export function announcePublishedChanges(
  port: ContentChanged,
  kind: ContentKind,
): ContentChangeHooks {
  const announceSave: CollectionAfterChangeHook = async ({ doc, previousDoc, req }) => {
    if (!quiet(req)) await announceAll(port, req, publishedChanges(kind, doc, previousDoc))
    return doc
  }
  const announceDelete: CollectionAfterDeleteHook = async ({ doc, req }) => {
    if (!quiet(req)) await port.announce({ ...kind, id: slugOf(doc) }, req)
    return doc
  }
  return { afterChange: [announceSave], afterDelete: [announceDelete] }
}

/**
 * Hooks for content listed on one page (a question, a resource): every save and delete is
 * announced by its id as the core names it (`toItemId`), drafts included, since the listing is
 * refreshed either way.
 */
export function announceEveryChange(port: ContentChanged, kind: ContentKind): ContentChangeHooks {
  const change = (doc: Stored): ContentChange => ({ ...kind, id: toItemId(doc.id ?? '') })
  const announceSave: CollectionAfterChangeHook = async ({ doc, req }) => {
    if (!quiet(req)) await announceAll(port, req, [change(doc)])
    return doc
  }
  const announceDelete: CollectionAfterDeleteHook = async ({ doc, req }) => {
    if (!quiet(req)) await port.announce(change(doc), req)
    return doc
  }
  return { afterChange: [announceSave], afterDelete: [announceDelete] }
}
