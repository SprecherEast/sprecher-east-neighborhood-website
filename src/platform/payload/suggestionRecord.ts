import type { PayloadRequest, Where } from 'payload'

import {
  appendDecision,
  lastDecision,
  type ItemId,
  type ReviewState,
  type SaveAnswer,
} from '@/platform/lib'

import { toItemId, toStoredId } from './storedId'
import { textOf, type StoredDoc } from './suggestionFields'

/*
 * What the suggestion store reads and writes of one item the owner names (#1871): the item as the
 * review rules need it, and the server's own write. Both bypass access, as the tools did before:
 * agents can't read drafts, and nothing read here goes back to the caller.
 */

export type Collection = 'posts' | 'events'

/** A document as the store reads it: its fields by name, whatever the collection. */
export const asStored = (doc: object): StoredDoc => doc as StoredDoc

/** The item as the rules need it, read with access bypassed: the live row, the latest draft, the saves. */
export async function readStored(req: PayloadRequest, collection: Collection, id: ItemId) {
  const stored = toStoredId(id)
  if (stored === null) return null
  const { payload } = req
  const read = (draft: boolean) =>
    payload
      .findByID({
        collection,
        id: stored,
        draft,
        depth: 0,
        overrideAccess: true,
        disableErrors: true,
      })
      .catch(() => null)
  const versions = payload
    .findVersions({
      collection,
      where: { parent: { equals: stored } },
      sort: '-updatedAt',
      limit: 2,
      depth: 0,
      overrideAccess: true,
    })
    .catch((error: unknown) => {
      payload.logger.warn({ err: error }, `Version history not read: ${collection} ${stored}`)
      return null
    })
  const [live, latest, saves] = await Promise.all([read(false), read(true), versions])
  if (!live || !latest) return null
  const state: ReviewState = {
    liveStatus: live._status === 'published' ? 'published' : 'draft',
    latestStatus: latest._status === 'published' ? 'published' : 'draft',
    moderationStatus: latest.moderationStatus ?? null,
    title: latest.title,
    liveTitle: live.title,
    publishDecision: latest.publishDecision ?? null,
    previousDecision: saves?.docs[1]?.version.publishDecision ?? null,
    previousVersionKnown: (saves?.docs.length ?? 0) >= 2,
  }
  const slug = typeof latest.slug === 'string' ? latest.slug : null
  return { stored, state, slug, latest: asStored(latest), live: asStored(live) }
}
export type Stored = NonNullable<Awaited<ReturnType<typeof readStored>>>

/**
 * Writes the change as the server, not as the caller: no `req` is passed, so `holdSuggestions` sees
 * no user and lets this one write through; the caller's rules have already decided it. A step
 * after saving (refreshing the site's pages) can fail once the row is already written, as the
 * database keeps no transactions, so a failed save is read back: when the item's record ends with
 * this very decision, the change went through and is answered as saved, not refreshed. Anything
 * else is refused, and the reason stays in the log, not with the caller.
 */
export async function writeAsServer(
  req: PayloadRequest,
  collection: Collection,
  item: Stored,
  data: StoredDoc,
  decision: string,
  { draft = false }: { draft?: boolean } = {},
): Promise<SaveAnswer> {
  const { stored } = item
  const record = appendDecision(item.state.publishDecision, decision)
  try {
    // `draft` saves a version only, so the live row a visitor reads stays as it is (#1488)
    const doc = await req.payload.update({
      collection,
      id: stored,
      data: { ...data, publishDecision: record },
      draft,
      depth: 0,
      overrideAccess: true,
    })
    return { status: 'saved', slug: textOf(doc.slug) ?? item.slug, refreshed: true }
  } catch (error) {
    const after = await readStored(req, collection, toItemId(stored))
    if (after && lastDecision(after.state.publishDecision) === decision) {
      req.payload.logger.warn(
        { err: error },
        `Saved on request, a step after saving failed: ${collection} ${stored}`,
      )
      return { status: 'saved', slug: after.slug ?? item.slug, refreshed: false }
    }
    // The site's own checks refused the save; the reason is for staff, not the caller
    req.payload.logger.warn({ err: error }, `Not saved on request: ${collection} ${stored}`)
    return { status: 'refused' }
  }
}

/**
 * The published items of a collection that match `where`, with the fields named, read with access
 * bypassed: the run log reads titles and run ids, never shown to an agent.
 */
export async function findPublished<Field extends 'title' | 'agentRunId' | 'sourceRunId'>(
  req: PayloadRequest,
  collection: Collection,
  where: Where,
  fields: readonly Field[],
) {
  const { docs } = await req.payload.find({
    collection,
    where: { and: [where, { _status: { equals: 'published' } }] },
    select: Object.fromEntries(fields.map((field) => [field, true])),
    pagination: false,
    depth: 0,
    overrideAccess: true,
    req,
  })
  return docs
}
