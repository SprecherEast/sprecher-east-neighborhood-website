import { type PayloadRequest, ValidationError } from 'payload'

import {
  listLimit,
  type BodyReading,
  type Filing,
  type PostChanges,
  type PostDraft,
  type PublishedByRun,
  type ReviewedItem,
  type SaveAnswer,
  type StoreAnswer,
  type SuggestedItem,
  type Suggestions,
} from '@/platform/lib'

import { readMarkdownContent, writeMarkdownContent } from './markdownContent'
import { toRichTextValue } from './richTextValue'
import { toItemId, toStoredId } from './storedId'
import { provenanceOf, type StoredDoc } from './suggestionFields'
import {
  type Collection,
  createWithTicket,
  findPublished,
  findStoredId,
  isUniqueRefusal,
  publishedFrom,
  readStored,
  sourceIdWhere,
  writeAsServer,
} from './suggestionRecord'
import { findWaiting } from './waitingSuggestions'

/*
 * The suggestion contract's store on Payload (decision 0026 §3.2, #1871): the one place AI agent
 * access reaches an event's or a post's table to file a suggestion or act on an item the owner
 * names. Each area binds it to its own collection and says how its fields map. Every Payload call
 * is the one the agent tools made before, with the same options: a create is the caller's, with
 * access applied, under the publish rule's ticket; a find that only needs an id, a read and a
 * write the owner's word allows bypass access, and the write is the server's own, with no
 * user, since an agent's own update is refused by collection access and by `holdSuggestions`.
 * The store does no authorization of its own: `desk.*` writes as the server with access bypassed,
 * so a caller must check the owner's connection and scope (and the source run) before every `desk`
 * call; the store is never the boundary. The `refused` answer
 * carries the original error only on the answer object, so a caller that copies it loses the cause.
 * Ids cross as the kernel's `ItemId` (`storedId.ts`): an id that is no stored id names nothing.
 */

/** How one content type maps onto its collection; the store does the rest. */
export type SuggestionBinding<
  Suggestion extends SuggestedItem,
  Draft extends PostDraft,
  Changes extends PostChanges,
> = {
  collection: Collection
  /** The content type's fields of a new suggestion, or `null` when it names no stored id. */
  toStored(suggestion: Suggestion): StoredDoc | null
  /** A stored document as the draft the owner's tool reads. */
  toDraft(doc: StoredDoc): Draft
  /** The fields a save changes, given the latest stored document; `null` for an id naming nothing. */
  toStoredChanges(changes: Changes, latest: StoredDoc): StoredDoc | null
}

/** The original error behind a `refused` answer, so the caller can rethrow it unchanged. */
const causes = new WeakMap<object, unknown>()
export const refusalCause = (answer: StoreAnswer): unknown => causes.get(answer)

const refusedBy = (error?: unknown): StoreAnswer => {
  const answer: StoreAnswer = { status: 'refused' }
  causes.set(answer, error)
  return answer
}

/**
 * The line on an item a publish put live from another version than the one named, taken back at
 * once (#1976): fixed words, as the store writes it for no caller.
 */
const TAKEN_BACK =
  'Taken back at once: a save landed while it was published, so another version than the one reviewed went live.'

/** The review rules' answer for an id that names nothing: a fresh one each time, so no caller can change another's. */
const refused = (): SaveAnswer => ({ status: 'refused' })

/**
 * The store over the request's Payload. The request's user is the caller of `store`; everything
 * else is the server's own.
 */
export function payloadSuggestions<
  Suggestion extends SuggestedItem,
  Draft extends PostDraft,
  Changes extends PostChanges,
>(binding: SuggestionBinding<Suggestion, Draft, Changes>) {
  const { collection } = binding

  return (req: PayloadRequest): Suggestions<Suggestion, Draft, Changes> => {
    const { payload } = req

    /** The id of the item stored with this source id, or this fingerprint when one is given. */
    const findStored = async (source: { externalId: string; contentHash?: string }) => {
      const found = await findStoredId(req, collection, sourceIdWhere(source))
      return found === null ? null : toItemId(found)
    }

    return {
      intake: {
        async readBody(markdown): Promise<BodyReading> {
          const reading = readMarkdownContent(payload, collection, markdown)
          return reading.ok ? { ok: true, body: toRichTextValue(reading.value) } : reading
        },

        findStored,

        /** Creates the item with a ticket carrying the filing; the ticket is spent when it is done. */
        async store(suggestion: Suggestion, filing: Filing): Promise<StoreAnswer> {
          const own = binding.toStored(suggestion)
          if (own === null) return refusedBy()
          const ticket = {
            collection,
            externalId: suggestion.externalId,
            publish: filing.publish,
            decision: filing.decision,
            agentRunId: filing.agentRunId,
            sourceRunId: filing.sourceRunId,
          }
          const data: StoredDoc = {
            ...own,
            _status: 'draft',
            moderationStatus: 'suggested',
            sourceName: suggestion.sourceName,
            sourceUrl: suggestion.sourceUrl,
            externalId: suggestion.externalId,
            contentHash: suggestion.contentHash,
            audience: suggestion.audience,
          }
          try {
            const doc = await createWithTicket(req, collection, data, ticket)
            // What was stored, not what was hoped for: the hook has the last word
            return {
              status: 'stored',
              id: toItemId(doc.id),
              published: doc._status === 'published',
            }
          } catch (error) {
            if (isUniqueRefusal(error)) return { status: 'duplicate' }
            if (error instanceof ValidationError) return refusedBy(error)
            throw error
          }
        },
      },

      desk: {
        async read(id): Promise<ReviewedItem<Draft> | null> {
          const item = await readStored(req, collection, id)
          if (!item) return null
          const { coverId, previewImageId } = binding.toDraft(item.live)
          return {
            state: item.state,
            slug: item.slug,
            draft: binding.toDraft(item.latest),
            // Nothing is live while the live row is a draft
            livePictures:
              item.state.liveStatus === 'published'
                ? { coverId, previewImageId }
                : { coverId: null, previewImageId: null },
            provenance: provenanceOf(item.latest),
          }
        },

        async waiting(limit) {
          const most = listLimit(limit)
          if (most === 0) return []
          const docs = await findWaiting(req, collection, most)
          return docs.map(({ id, title }) => ({ id: toItemId(id), title }))
        },

        async markdownOf(body) {
          return writeMarkdownContent(payload, collection, body)
        },

        async publish(id, { decision, approve, sourceRunId, version }) {
          const item = await readStored(req, collection, id)
          if (!item) return refused()
          // Only the version the caller read goes live (#1976): an unknown latest version is stale too
          if (version !== undefined && item.state.latestVersion !== version) {
            return { status: 'stale' }
          }
          const data = {
            _status: 'published',
            ...(approve ? { moderationStatus: 'approved' } : {}),
            ...(sourceRunId !== undefined ? { sourceRunId } : {}),
          }
          const answer = await writeAsServer(req, collection, item, data, decision)
          if (version === undefined || answer.status !== 'saved') return answer
          // Payload publishes whatever version is the latest as it writes: when a save landed
          // after the read, that save went live, so it is taken back at once and answered stale
          if (await publishedFrom(req, collection, item.stored, decision, version)) return answer
          req.payload.logger.warn(
            `Another version went live than the one named, taken back: ${collection} ${item.stored}`,
          )
          const live = await readStored(req, collection, id)
          if (!live) return { status: 'stale' }
          const back = { _status: 'draft', moderationStatus: 'suggested' }
          const takenBack = await writeAsServer(req, collection, live, back, TAKEN_BACK)
          if (takenBack.status !== 'saved') {
            req.payload.logger.error(`Live and not taken back, staff must: ${collection} ${id}`)
            throw new Error(`Not taken back: ${collection} ${id}`)
          }
          return { status: 'stale' }
        },

        async takeBack(id, { decision }) {
          const item = await readStored(req, collection, id)
          if (!item) return refused()
          const data = { _status: 'draft', moderationStatus: 'suggested' }
          return writeAsServer(req, collection, item, data, decision)
        },

        async saveDraft(id, changes, { decision, versionOnly }) {
          const item = await readStored(req, collection, id)
          // A full save is for an item that is not live: on a live one it would change the site
          if (!item || (!versionOnly && item.state.liveStatus === 'published')) return refused()
          const own = binding.toStoredChanges(changes, item.latest)
          if (own === null) return refused()
          // A revision of a live item is a draft version only; the live row is not written
          return writeAsServer(req, collection, item, { ...own, _status: 'draft' }, decision, {
            draft: versionOnly,
          })
        },
      },

      published: {
        async fromRuns(runIds): Promise<PublishedByRun[]> {
          if (runIds.length === 0) return []
          const named = [...runIds]
          const docs = await findPublished(
            req,
            collection,
            { or: [{ agentRunId: { in: named } }, { sourceRunId: { in: named } }] },
            ['title', 'agentRunId', 'sourceRunId'],
          )
          return docs.map((doc) => ({
            id: toItemId(doc.id),
            title: doc.title,
            agentRunId: doc.agentRunId ?? null,
            sourceRunId: doc.sourceRunId ?? null,
          }))
        },

        async among(ids) {
          const stored = ids.flatMap((id) => toStoredId(id) ?? [])
          if (stored.length === 0) return []
          const docs = await findPublished(req, collection, { id: { in: stored } }, ['title'])
          return docs.map((doc) => ({ id: toItemId(doc.id), title: doc.title }))
        },
      },
    }
  }
}
