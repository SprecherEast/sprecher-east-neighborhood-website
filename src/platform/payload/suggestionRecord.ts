import {
  type PayloadRequest,
  type RequiredDataFromCollectionSlug,
  ValidationError,
  type Where,
} from 'payload'

import {
  appendDecision,
  lastDecision,
  type ItemId,
  type ReviewState,
  type SaveAnswer,
} from '@/platform/lib'

import { keysetSort } from './keyset'

import { issuePublishTicket, type PublishTicket, spendPublishTicket } from './publishTicket'
import { toItemId, toStoredId } from './storedId'
import { textOf, type StoredDoc } from './suggestionFields'

/*
 * What the suggestion store reads and writes of one item the owner names (#1871): the item as the
 * review rules need it, and the server's own write. Both bypass access, as the tools did before:
 * agents can't read drafts, and nothing read here goes back to the caller. The store and the AI
 * agent tools share these, so each Payload call is written once.
 *
 * None of it authorizes anything: a caller checks the owner's connection and scope (and the source
 * run) first, then calls it.
 */

export type Collection = 'posts' | 'events'

/** A document as the store reads it: its fields by name, whatever the collection. */
export const asStored = (doc: object): StoredDoc => doc as StoredDoc

/**
 * A version as the contract's token: its id and when it was last written. Payload's autosave
 * rewrites its latest version in place under the same id, so the id alone would not change with
 * every save.
 */
const versionToken = ({ id, updatedAt }: { id: number | string; updatedAt: string }) =>
  `${id}@${updatedAt}`

/**
 * The item as the rules need it, read with access bypassed: the live row, the latest draft, the
 * saves. The rows are read between two reads of the version history, so the token handed on is
 * the one of the content handed with it: when a save lands in between, or the draft read gives
 * content other than the latest version's, the item is read once more, and when that happens
 * again the history counts as unread (no token, no version before it). It counts as unread too
 * when the two latest versions were written at the same time: Payload's draft read can't tell
 * which is the latest either. The title and body are in the version's own row, so the text a
 * judgment is bound to is whole; with no transactions, fields Payload keeps in rows of their own
 * (lists, relationships) can still be caught half-written by a save landing as they are read.
 * `null` means no item has the id; a read that fails throws, so a caller waits rather than
 * taking the item for gone.
 */
export async function readStored(req: PayloadRequest, collection: Collection, id: ItemId) {
  const stored = toStoredId(id)
  if (stored === null) return null
  const once = await readRows(req, collection, stored)
  const rows = once?.changed ? await readRows(req, collection, stored) : once
  if (!rows) return null
  if (rows.changed) {
    req.payload.logger.warn(
      `Version not known (saved while read, or the draft read is not the latest version's content): ${collection} ${stored}`,
    )
  }
  const { live, latest } = rows
  const saves = rows.changed ? null : rows.saves
  const state: ReviewState = {
    liveStatus: live._status === 'published' ? 'published' : 'draft',
    latestStatus: latest._status === 'published' ? 'published' : 'draft',
    moderationStatus: latest.moderationStatus ?? null,
    title: latest.title,
    liveTitle: live.title,
    publishDecision: latest.publishDecision ?? null,
    previousDecision: saves?.docs[1]?.version.publishDecision ?? null,
    previousVersionKnown: (saves?.docs.length ?? 0) >= 2,
    latestVersion: saves?.docs[0] ? versionToken(saves.docs[0]) : null,
  }
  const slug = typeof latest.slug === 'string' ? latest.slug : null
  return { stored, state, slug, latest: asStored(latest), live: asStored(live) }
}

/** Whether the two latest versions of a history read have the same time. */
function tiedAtTop(read: { docs: readonly { updatedAt: string }[] } | null) {
  const [first, second] = read?.docs ?? []
  return first !== undefined && second !== undefined && first.updatedAt === second.updatedAt
}

/**
 * Whether `doc`, as Payload's draft read gave it, is the content of `version`. Payload stamps a
 * version's content with its status and when it was written, and the draft read gives that
 * content as it is, or the live row a publish wrote its version from. It can give an older draft
 * once a publish's version is marked latest but the older draft not yet unmarked, or, until the
 * next save, when a draft save lands between a publish's live row and its version.
 */
const isContentOf = (doc: VersionStamp, version: VersionStamp) =>
  (doc._status ?? null) === (version._status ?? null) && doc.updatedAt === version.updatedAt
type VersionStamp = { _status?: 'draft' | 'published' | null; updatedAt: string }

/**
 * The live row and the latest draft, read between two reads of the version history; `changed`
 * when the latest version is not the same at the end as at the start, or the draft read is not
 * its content. `saves` is `null` when the history could not be read, or when its two latest
 * versions have the same time in either read.
 */
async function readRows(req: PayloadRequest, collection: Collection, stored: number) {
  const { payload } = req
  // `null` only when no row has the id: a read that fails throws, so it is never taken for gone
  const read = (draft: boolean) =>
    payload.findByID({
      collection,
      id: stored,
      draft,
      depth: 0,
      overrideAccess: true,
      disableErrors: true,
    })
  const history = () =>
    payload
      .findVersions({
        collection,
        where: { parent: { equals: stored } },
        // Payload's draft read takes the latest by time alone, so which of two versions saved at
        // the same time it takes is not known: `tiedAtTop` refuses that tie. Below the top, the
        // id orders two versions with one time, the newer row first
        sort: keysetSort('updatedAt', 'desc'),
        limit: 2,
        depth: 0,
        overrideAccess: true,
      })
      .catch((error: unknown) => {
        payload.logger.warn({ err: error }, `Version history not read: ${collection} ${stored}`)
        return null
      })
  const saves = await history()
  const [live, latest] = await Promise.all([read(false), read(true)])
  if (!live || !latest) return null
  const after = saves && (await history())
  const tokenOf = (read: typeof saves) => (read?.docs[0] ? versionToken(read.docs[0]) : null)
  const top = saves?.docs[0]
  const changed =
    (saves !== null && after !== null && tokenOf(saves) !== tokenOf(after)) ||
    (top !== undefined && !isContentOf(latest, top.version))
  const tied = [saves, after].some(tiedAtTop)
  if (tied) {
    payload.logger.warn(
      `Two latest versions saved at once, version not known: ${collection} ${stored}`,
    )
  }
  return { live, latest, saves: after === null || tied ? null : saves, changed }
}
export type Stored = NonNullable<Awaited<ReturnType<typeof readStored>>>

/** How many of the newest versions `publishedFrom` looks through for the one a publish wrote. */
const VERSIONS_AFTER_A_PUBLISH = 10

/**
 * Whether the version a publish just wrote went live from `version`: the newest published version
 * whose record ends with `decision` has `version`, unchanged, right below it. Payload writes a
 * publish onto whatever version is the latest when it runs, so a save landing between the
 * caller's read and that write puts its own content live; this is how the caller finds out. A
 * history that can't be read, or that no longer shows the two side by side, is `false`.
 */
export async function publishedFrom(
  req: PayloadRequest,
  collection: Collection,
  stored: number,
  decision: string,
  version: string,
): Promise<boolean> {
  const history = await req.payload
    .findVersions({
      collection,
      where: { parent: { equals: stored } },
      sort: keysetSort('updatedAt', 'desc'),
      limit: VERSIONS_AFTER_A_PUBLISH,
      depth: 0,
      overrideAccess: true,
    })
    .catch(() => null)
  const docs = history?.docs ?? []
  const at = docs.findIndex(
    ({ version: content }) =>
      content._status === 'published' && lastDecision(content.publishDecision ?? null) === decision,
  )
  const below = at >= 0 ? docs[at + 1] : undefined
  return below !== undefined && versionToken(below) === version
}

/**
 * Writes the change as the server, not as the caller: no `req` is passed, so `holdSuggestions` sees
 * no user and lets this one write through; the caller's rules have already decided it. A step
 * Payload runs after saving can fail once the row is already written, as the database keeps no
 * transactions, so a failed save is read back: when the item's record ends with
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
    const after = await readStored(req, collection, toItemId(stored)).catch(() => null)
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

/** The database refusing a second item with the same source ID or fingerprint. */
export const isUniqueRefusal = (error: unknown) =>
  error instanceof ValidationError &&
  error.data.errors.some((e) => e.path === 'externalId' || e.path === 'contentHash')

/** Matches the item with this source id, or this fingerprint when one is given. */
export const sourceIdWhere = ({
  externalId,
  contentHash,
}: {
  externalId: string
  contentHash?: string
}): Where =>
  contentHash === undefined
    ? { externalId: { equals: externalId } }
    : { or: [{ externalId: { equals: externalId } }, { contentHash: { equals: contentHash } }] }

/**
 * The stored id of the item `where` matches, if any. Read with access bypassed: suggestions are
 * drafts the agent can't read, and only the id is used.
 */
export async function findStoredId(req: PayloadRequest, collection: Collection, where: Where) {
  const { docs } = await req.payload.find({
    collection,
    where,
    limit: 1,
    depth: 0,
    select: {},
    overrideAccess: true,
  })
  return docs[0]?.id ?? null
}

/**
 * Creates an item as the caller, with access applied, under the publish rule's ticket: a publish
 * runs the collection's full validation, anything else saves a draft. The ticket is spent when the
 * create is done, however it ends. Returns what was stored, not what was hoped for (the hook has
 * the last word), or throws the create's own error for the caller to answer.
 */
export async function createWithTicket(
  req: PayloadRequest,
  collection: Collection,
  data: StoredDoc,
  ticket: PublishTicket,
) {
  const context = issuePublishTicket(ticket)
  const common = { collection, depth: 0, overrideAccess: false, user: req.user, context } as const
  try {
    return ticket.publish
      ? await req.payload.create({
          ...common,
          // Checked by the binding's mapper; a publish runs the collection's full validation too
          data: {
            ...data,
            _status: 'published',
          } as unknown as RequiredDataFromCollectionSlug<'events'>,
        })
      : await req.payload.create({
          ...common,
          data: data as unknown as RequiredDataFromCollectionSlug<'events'>,
          draft: true,
        })
  } finally {
    spendPublishTicket(context)
  }
}
