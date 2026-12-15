import type {
  CollectionAfterChangeHook,
  CollectionAfterDeleteHook,
  CollectionSlug,
  PayloadRequest,
} from 'payload'

import type { ContentChange, ContentChanged, ContentKind } from '@/platform/lib/contentChanged'

import { toItemId } from './storedId'

type Stored = { id?: number | string; slug?: string | null; _status?: string | null }

/** A collection's `afterChange` and `afterDelete` hooks that announce, to spread into its `hooks`. */
export type ContentChangeHooks = {
  afterChange: CollectionAfterChangeHook[]
  afterDelete: CollectionAfterDeleteHook[]
}

/**
 * A `beforeOperation` hook that only reads ahead and leaves the operation as it is, so it fits any
 * collection's hooks.
 */
type ReadAhead = (hook: {
  args: unknown
  collection: { slug: string }
  operation: string
  req: PayloadRequest
}) => Promise<void>

/** The hooks for content with drafts: the same, and a read of the published item before a publish. */
export type PublishedChangeHooks = ContentChangeHooks & { beforeOperation: ReadAhead[] }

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
  // The item takes the address on its first publish and on a rename
  const arrived = before === null || before !== id
  const renamed = before !== null && before !== id
  return [
    {
      ...kind,
      id,
      ...(renamed && { previousId: before }),
      ...(arrived && { itemId: toItemId(doc.id ?? '') }),
    },
  ]
}

// Where a publish keeps the item as it was last published, from before the save to after it
const PUBLISHED_BEFORE = 'publishedBefore'
const itemKey = (collection: string, id: number | string) => `${collection}:${id}`

/** The items read ahead of their publish in this request, by collection and id. */
function publishedBefore(req: PayloadRequest): Map<string, Stored | null> {
  const known = req.context[PUBLISHED_BEFORE]
  if (known instanceof Map) return known
  const fresh = new Map<string, Stored | null>()
  req.context[PUBLISHED_BEFORE] = fresh
  return fresh
}

/**
 * Before a publish, reads the item as visitors last saw it: the main row, which only a publish
 * changes. Payload hands `afterChange` the latest draft as `previousDoc`, and with autosave that
 * draft already has the new slug, so a rename made in Admin would look like no rename (#838).
 */
const readPublished: ReadAhead = async ({ args, collection, operation, req }) => {
  const { id, data } = args as { id?: number | string; data?: Stored }
  const publishing = operation === 'update' && id !== undefined && data?._status === 'published'
  if (!publishing || quiet(req)) return
  const published = await req.payload.findByID({
    // The hook fits any collection, so its slug comes as plain text
    collection: collection.slug as CollectionSlug,
    id,
    depth: 0,
    select: { slug: true, _status: true },
    draft: false,
    disableErrors: true,
    overrideAccess: true,
    req,
  })
  publishedBefore(req).set(itemKey(collection.slug, id), published ?? null)
}

/** The item as visitors knew it before this save: the one read ahead of a publish, if any. */
function knownBefore(req: PayloadRequest, collection: string, doc: Stored, previous?: Stored) {
  const key = itemKey(collection, doc.id ?? '')
  const known = publishedBefore(req)
  if (!known.has(key)) return previous
  const published = known.get(key) ?? null
  known.delete(key)
  return published
}

/**
 * Announces each change, the request going along so a listener that stores something does it in
 * the save's own request. A listener that fails is logged as a warning, not thrown: the database
 * keeps no transactions, so the save already stands, and a throw here would only stop the steps
 * Payload runs after this hook, the search plugin's sync among them, leaving search showing old
 * or withdrawn text (#1670).
 */
async function announceAll(
  port: ContentChanged,
  req: PayloadRequest,
  collection: string,
  changes: ContentChange[],
) {
  for (const change of changes) {
    req.payload.logger.info(`Content changed: ${change.area} ${change.type} ${change.id}`)
    try {
      await port.announce(change, req)
    } catch (error) {
      req.payload.logger.warn(
        { err: error, collection, id: change.id },
        `Content changed but the site was not fully refreshed: ${collection} ${change.id}`,
      )
    }
  }
}

/**
 * Hooks for content with drafts and its own address (an event, a post, a page): a save announces
 * the item when it is published (with the item itself when it has just taken the address), or the
 * address visitors knew when it was taken back to draft; a draft that was never published
 * announces nothing. A publish is compared with the item as last published. A delete always
 * announces its slug.
 */
export function announcePublishedChanges(
  port: ContentChanged,
  kind: ContentKind,
): PublishedChangeHooks {
  const announceSave: CollectionAfterChangeHook = async ({ collection, doc, previousDoc, req }) => {
    const before = knownBefore(req, collection?.slug, doc, previousDoc)
    const changes = publishedChanges(kind, doc, before)
    if (!quiet(req)) await announceAll(port, req, collection?.slug, changes)
    return doc
  }
  const announceDelete: CollectionAfterDeleteHook = async ({ collection, doc, req }) => {
    if (!quiet(req)) await announceAll(port, req, collection?.slug, [{ ...kind, id: slugOf(doc) }])
    return doc
  }
  return {
    beforeOperation: [readPublished],
    afterChange: [announceSave],
    afterDelete: [announceDelete],
  }
}

/**
 * Hooks for content listed on one page (a question, a resource): every save and delete is
 * announced by its id as the core names it (`toItemId`), drafts included, since the listing is
 * refreshed either way.
 */
export function announceEveryChange(port: ContentChanged, kind: ContentKind): ContentChangeHooks {
  const change = (doc: Stored): ContentChange => ({ ...kind, id: toItemId(doc.id ?? '') })
  const announceSave: CollectionAfterChangeHook = async ({ collection, doc, req }) => {
    if (!quiet(req)) await announceAll(port, req, collection?.slug, [change(doc)])
    return doc
  }
  const announceDelete: CollectionAfterDeleteHook = async ({ collection, doc, req }) => {
    if (!quiet(req)) await announceAll(port, req, collection?.slug, [change(doc)])
    return doc
  }
  return { afterChange: [announceSave], afterDelete: [announceDelete] }
}
