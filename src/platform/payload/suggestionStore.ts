import {
  type PayloadRequest,
  type RequiredDataFromCollectionSlug,
  ValidationError,
  type Where,
} from 'payload'

import type {
  BodyReading,
  Filing,
  PostChanges,
  PostDraft,
  PublishedByRun,
  ReviewedItem,
  SaveAnswer,
  StoreAnswer,
  SuggestedItem,
  Suggestions,
} from '@/platform/lib'

import { readMarkdownContent } from './markdownContent'
import { issuePublishTicket, spendPublishTicket } from './publishTicket'
import { toRichTextValue } from './richTextValue'
import { toItemId, toStoredId } from './storedId'
import type { StoredDoc } from './suggestionFields'
import { type Collection, readStored, writeAsServer } from './suggestionRecord'

/*
 * The suggestion contract's store on Payload (decision 0026 §3.2, #1871): the one place AI agent
 * access reaches an event's or a post's table to file a suggestion or act on an item the owner
 * names. Each area binds it to its own collection and says how its fields map. Every Payload call
 * is the one the agent tools made before, with the same options: a create is the caller's, with
 * access applied, under the publish rule's ticket; a find that only needs an id, a hold, a read
 * and a write the owner's word allows bypass access, and the write is the server's own, with no
 * user, since an agent's own update is refused by collection access and by `holdSuggestions`.
 * Ids cross as the kernel's `ItemId` (`storedId.ts`): an id that is no stored id names nothing.
 */

/** What a create takes: the binding's fields are checked by the collection's own validation. */
type CreateData = RequiredDataFromCollectionSlug<'events'>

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

/** The database refusing a second item with the same source ID or fingerprint. */
const isUniqueRefusal = (error: unknown) =>
  error instanceof ValidationError &&
  error.data.errors.some((e) => e.path === 'externalId' || e.path === 'contentHash')

const PUBLISHED: Where = { _status: { equals: 'published' } }

/** The review rules' answer for an id that names nothing. */
const REFUSED: SaveAnswer = { status: 'refused' }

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
    const findStored = async ({
      externalId,
      contentHash,
    }: {
      externalId: string
      contentHash?: string
    }) => {
      const where: Where =
        contentHash === undefined
          ? { externalId: { equals: externalId } }
          : {
              or: [
                { externalId: { equals: externalId } },
                { contentHash: { equals: contentHash } },
              ],
            }
      // Read with access bypassed: suggestions are drafts the agent can't read, and only the id is used
      const { docs } = await payload.find({
        collection,
        where,
        limit: 1,
        depth: 0,
        select: {},
        overrideAccess: true,
      })
      const found = docs[0]
      return found ? toItemId(found.id) : null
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
          const context = issuePublishTicket({
            collection,
            externalId: suggestion.externalId,
            publish: filing.publish,
            decision: filing.decision,
            agentRunId: filing.agentRunId,
            sourceRunId: filing.sourceRunId,
          })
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
          const common = {
            collection,
            depth: 0,
            overrideAccess: false,
            user: req.user,
            context,
          } as const
          try {
            const doc = filing.publish
              ? await payload.create({
                  ...common,
                  // A publish runs the collection's full validation too
                  data: { ...data, _status: 'published' } as unknown as CreateData,
                })
              : await payload.create({
                  ...common,
                  data: data as unknown as CreateData,
                  draft: true,
                })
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
          } finally {
            spendPublishTicket(context)
          }
        },

        /**
         * Holds an item a failed publish attempt stored anyway: an unpublished `suggested` draft,
         * with the reason. The server writes it, since an agent can't update.
         */
        async hold(id, decision) {
          const stored = toStoredId(id)
          if (stored === null) throw new Error(`No item to hold: ${id}`)
          await payload.update({
            collection,
            id: stored,
            data: { _status: 'draft', moderationStatus: 'suggested', publishDecision: decision },
            depth: 0,
            overrideAccess: true,
          })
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
          }
        },

        async publish(id, { decision, approve, sourceRunId }) {
          const item = await readStored(req, collection, id)
          if (!item) return REFUSED
          const data = {
            _status: 'published',
            ...(approve ? { moderationStatus: 'approved' } : {}),
            ...(sourceRunId !== undefined ? { sourceRunId } : {}),
          }
          return writeAsServer(req, collection, item, data, decision)
        },

        async takeBack(id, { decision }) {
          const item = await readStored(req, collection, id)
          if (!item) return REFUSED
          const data = { _status: 'draft', moderationStatus: 'suggested' }
          return writeAsServer(req, collection, item, data, decision)
        },

        async saveDraft(id, changes, { decision, versionOnly }) {
          const item = await readStored(req, collection, id)
          // A full save is for an item that is not live: on a live one it would change the site
          if (!item || (!versionOnly && item.state.liveStatus === 'published')) return REFUSED
          const own = binding.toStoredChanges(changes, item.latest)
          if (own === null) return REFUSED
          // A revision of a live item is a draft version only; the live row is not written
          return writeAsServer(req, collection, item, { ...own, _status: 'draft' }, decision, {
            draft: versionOnly,
          })
        },
      },

      published: {
        async fromRuns(runIds): Promise<PublishedByRun[]> {
          if (runIds.length === 0) return []
          const { docs } = await payload.find({
            collection,
            where: {
              and: [
                { or: [{ agentRunId: { in: [...runIds] } }, { sourceRunId: { in: [...runIds] } }] },
                PUBLISHED,
              ],
            },
            select: { title: true, agentRunId: true, sourceRunId: true },
            pagination: false,
            depth: 0,
            overrideAccess: true,
            req,
          })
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
          const { docs } = await payload.find({
            collection,
            where: { and: [{ id: { in: stored } }, PUBLISHED] },
            select: { title: true },
            pagination: false,
            depth: 0,
            overrideAccess: true,
            req,
          })
          return docs.map((doc) => ({ id: toItemId(doc.id), title: doc.title }))
        },
      },
    }
  }
}
