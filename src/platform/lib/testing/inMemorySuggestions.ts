import type { RichTextValue } from '../content'
import type { ItemId } from '../itemId'
import type { ModerationStatus } from '../reviewQueue'
import type {
  BodyReading,
  EventChanges,
  EventDraft,
  Filing,
  PostChanges,
  PostDraft,
  ReviewedItem,
  SaveAnswer,
  SuggestedEvent,
  SuggestedItem,
  Suggestions,
} from '../suggestions'

/** What the fake keeps of one version of an item. */
type Version<Draft> = {
  status: 'draft' | 'published'
  moderationStatus: ModerationStatus | null
  publishDecision: string | null
  draft: Draft
}

type Stored<Draft> = {
  id: ItemId
  slug: string
  externalId: string
  contentHash: string
  agentRunId: string
  sourceRunId: string | null
  /** Every save, oldest first: the latest is the last. */
  versions: Version<Draft>[]
  /** The live version, `null` while nothing has been published. */
  live: Version<Draft> | null
}

/** Options for the fake. */
export type InMemorySuggestionsOptions<Suggestion extends SuggestedItem, Draft, Changes> = {
  /** The draft a stored suggestion starts as. */
  toDraft(suggestion: Suggestion): Draft
  /** The changes a save applies to a draft. */
  applyChanges?(draft: Draft, changes: Changes): Draft
  /** Saves answer that the site's pages were not refreshed. */
  refreshFails?: boolean
  /** The suggestions the store's own checks refuse; a blank title by default. */
  refuses?(suggestion: Suggestion): boolean
}

/** The draft of a suggested post. */
export const postDraftOf = (suggestion: SuggestedItem): PostDraft => ({
  title: suggestion.title,
  summary: suggestion.summary,
  previewTitle: null,
  previewSummary: null,
  body: suggestion.body,
  coverId: suggestion.imageId,
  previewImageId: null,
  categoryIds: suggestion.categoryIds,
})

/** The draft of a suggested event. */
export const eventDraftOf = (suggestion: SuggestedEvent): EventDraft => ({
  ...postDraftOf(suggestion),
  day: suggestion.day,
  timeStart: suggestion.timeStart,
  timeEnd: suggestion.timeEnd,
  registrationUrl: null,
})

/** Adds a decision to the record kept on an item, one per line. */
const appended = (record: string | null, decision: string) =>
  record?.trim() ? `${record.trimEnd()}\n${decision}` : decision

// A body is opaque to the core: the fake keeps the Markdown it was read from
const asBody = (markdown: string) => ({ markdown }) as unknown as RichTextValue

/** The fake's reader: a `<Refused>` tag is refused with a reason, an `<Unclosed>` tag is unread. */
function readMarkdown(markdown: string): BodyReading {
  const refused = [...markdown.matchAll(/<Refused\b/g)].map(() => ({
    tag: 'Refused',
    reason: 'This tag is not allowed.',
  }))
  const unclosed = [...markdown.matchAll(/<Unclosed\b/g)].length
  if (refused.length === 0 && unclosed === 0) return { ok: true, body: asBody(markdown) }
  return {
    ok: false,
    problems: {
      refused,
      unread: unclosed > 0 ? [{ tag: 'Unclosed', count: unclosed }] : [],
    },
  }
}

/**
 * A store of suggestions for use-case tests; `testing/suggestionsContract.ts` holds it to the real
 * one. Ids are numbers as text, in the order the items were stored.
 */
export function inMemorySuggestions<
  Suggestion extends SuggestedItem,
  Draft extends { title: string },
  Changes,
>({
  toDraft,
  applyChanges = (draft, changes) => ({ ...draft, ...changes }),
  refreshFails = false,
  refuses = ({ title }) => title.trim() === '',
}: InMemorySuggestionsOptions<Suggestion, Draft, Changes>): Suggestions<
  Suggestion,
  Draft,
  Changes
> {
  const items = new Map<ItemId, Stored<Draft>>()

  const latestOf = (item: Stored<Draft>) => item.versions[item.versions.length - 1]!

  /** Saves a new version of the item, with the decision added to its record. */
  function save(
    item: Stored<Draft>,
    change: Partial<Version<Draft>>,
    decision: string,
  ): SaveAnswer {
    const latest = latestOf(item)
    const version = {
      ...latest,
      ...change,
      publishDecision: appended(latest.publishDecision, decision),
    }
    item.versions.push(version)
    return { status: 'saved', slug: item.slug, refreshed: !refreshFails }
  }

  function read(id: ItemId): ReviewedItem<Draft> | null {
    const item = items.get(id)
    if (!item) return null
    const latest = latestOf(item)
    const before = item.versions.length >= 2 ? item.versions[item.versions.length - 2]! : null
    const live = item.live
    const pictures = (live?.draft ?? {}) as Partial<PostDraft>
    return {
      state: {
        liveStatus: live?.status ?? 'draft',
        latestStatus: latest.status,
        moderationStatus: latest.moderationStatus,
        title: latest.draft.title,
        liveTitle: (live ?? latest).draft.title,
        publishDecision: latest.publishDecision,
        previousDecision: before?.publishDecision ?? null,
        previousVersionKnown: before !== null,
      },
      slug: item.slug,
      draft: latest.draft,
      livePictures: {
        coverId: pictures.coverId ?? null,
        previewImageId: pictures.previewImageId ?? null,
      },
    }
  }

  /** The item, saved through `change`; refused for an id the store never gave. */
  const act = (id: ItemId, change: (item: Stored<Draft>) => SaveAnswer): SaveAnswer => {
    const item = items.get(id)
    return item ? change(item) : { status: 'refused' }
  }

  const publishedNow = () => [...items.values()].filter((item) => item.live?.status === 'published')

  return {
    intake: {
      async readBody(markdown) {
        return readMarkdown(markdown)
      },

      async findStored({ externalId, contentHash }) {
        const found = [...items.values()].find(
          (item) =>
            item.externalId === externalId ||
            (contentHash !== undefined && item.contentHash === contentHash),
        )
        return found?.id ?? null
      },

      async store(suggestion, filing: Filing) {
        if (refuses(suggestion)) return { status: 'refused' }
        const stored = [...items.values()].some(
          (item) =>
            item.externalId === suggestion.externalId ||
            item.contentHash === suggestion.contentHash,
        )
        if (stored) return { status: 'duplicate' }
        const id = String(items.size + 1)
        const status = filing.publish ? 'published' : 'draft'
        const version: Version<Draft> = {
          status,
          moderationStatus: filing.publish ? 'approved' : 'suggested',
          publishDecision: filing.decision,
          draft: toDraft(suggestion),
        }
        items.set(id, {
          id,
          slug: suggestion.slug,
          externalId: suggestion.externalId,
          contentHash: suggestion.contentHash,
          agentRunId: filing.agentRunId,
          sourceRunId: filing.sourceRunId,
          versions: [version],
          live: filing.publish ? version : null,
        })
        return { status: 'stored', id, published: filing.publish }
      },

      async hold(id, decision) {
        const item = items.get(id)
        if (!item) throw new Error(`No item ${id} to hold`)
        save(item, { status: 'draft', moderationStatus: 'suggested' }, decision)
        item.live = null
      },
    },

    desk: {
      async read(id) {
        return read(id)
      },

      async publish(id, { decision, approve, sourceRunId }) {
        return act(id, (item) => {
          const answer = save(
            item,
            { status: 'published', ...(approve ? { moderationStatus: 'approved' as const } : {}) },
            decision,
          )
          item.live = latestOf(item)
          if (sourceRunId !== undefined) item.sourceRunId = sourceRunId
          return answer
        })
      },

      async takeBack(id, { decision }) {
        return act(id, (item) => {
          const answer = save(item, { status: 'draft', moderationStatus: 'suggested' }, decision)
          item.live = null
          return answer
        })
      },

      async saveDraft(id, changes, { decision, versionOnly }) {
        return act(id, (item) => {
          const draft = applyChanges(latestOf(item).draft, changes)
          // A revision of a live item waits as a draft; its live version is untouched
          const answer = save(
            item,
            { draft, ...(versionOnly ? { status: 'draft' as const } : {}) },
            decision,
          )
          if (!versionOnly && item.live) item.live = latestOf(item)
          return answer
        })
      },
    },

    published: {
      async fromRuns(runIds) {
        return publishedNow()
          .filter(
            (item) =>
              runIds.includes(item.agentRunId) ||
              (item.sourceRunId !== null && runIds.includes(item.sourceRunId)),
          )
          .map((item) => ({
            id: item.id,
            title: item.live!.draft.title,
            agentRunId: item.agentRunId,
            sourceRunId: item.sourceRunId,
          }))
      },

      async among(ids) {
        return publishedNow()
          .filter((item) => ids.includes(item.id))
          .map((item) => ({ id: item.id, title: item.live!.draft.title }))
      },
    },
  }
}

/** A store of suggested posts. */
export const inMemoryPostSuggestions = (
  options: Partial<InMemorySuggestionsOptions<SuggestedItem, PostDraft, PostChanges>> = {},
) => inMemorySuggestions({ toDraft: postDraftOf, ...options })

/** A store of suggested events. */
export const inMemoryEventSuggestions = (
  options: Partial<InMemorySuggestionsOptions<SuggestedEvent, EventDraft, EventChanges>> = {},
) => inMemorySuggestions({ toDraft: eventDraftOf, ...options })
