import type { ItemId } from '../itemId'
import type {
  EventChanges,
  EventDraft,
  Filing,
  ItemDraft,
  PostChanges,
  PostDraft,
  SuggestedEvent,
  SuggestedItem,
  Suggestions,
} from '../suggestions'
import type { SuggestedPost } from '../suggestedPost'
import { lastDecision, TAKEN_BACK_UNREVIEWED } from '../decisionRecord'
import { listLimit } from '../paging'
import { blankToNull } from '../reviewQueue'
import { markdownOf, readMarkdown } from './inMemoryBodyReader'
import {
  latestOf,
  shopOf,
  type InMemorySuggestionsOptions,
  type Pictured,
  type Shop,
  type Version,
} from './inMemoryShop'

export type { InMemorySuggestionsOptions } from './inMemoryShop'

/** The fields every draft starts with. */
const itemDraftOf = (suggestion: SuggestedItem): ItemDraft => ({
  title: suggestion.title,
  summary: suggestion.summary,
  previewTitle: null,
  previewSummary: null,
  body: suggestion.body,
  coverId: suggestion.imageId,
  previewImageId: null,
  categoryIds: suggestion.categoryIds,
})

/** The draft of a suggested post. */
export const postDraftOf = (suggestion: SuggestedPost): PostDraft => ({
  ...itemDraftOf(suggestion),
  currentUntil: suggestion.currentUntil ?? null,
})

/** The draft of a suggested event. */
export const eventDraftOf = (suggestion: SuggestedEvent): EventDraft => ({
  ...itemDraftOf(suggestion),
  day: suggestion.day,
  timeStart: suggestion.timeStart,
  timeEnd: suggestion.timeEnd,
  registrationUrl: null,
  locationType: 'in-person',
})

const textOrNull = (value: string) => {
  const text = blankToNull(value)
  return typeof text === 'string' ? text : null
}

function intakeOf<Suggestion extends SuggestedItem, Draft extends Pictured, Changes>(
  shop: Shop<Suggestion, Draft, Changes>,
): Suggestions<Suggestion, Draft, Changes>['intake'] {
  const { items } = shop
  return {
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
      if (shop.refuses(suggestion)) return { status: 'refused' }
      const stored = [...items.values()].some(
        (item) =>
          item.externalId === suggestion.externalId || item.contentHash === suggestion.contentHash,
      )
      if (stored) return { status: 'duplicate' }
      const id = String(items.size + 1)
      const version: Version<Draft> = {
        id: shop.nextVersion(),
        status: filing.publish ? 'published' : 'draft',
        moderationStatus: filing.publish ? 'approved' : 'suggested',
        publishDecision: filing.decision,
        draft: shop.toDraft(suggestion),
      }
      items.set(id, {
        id,
        slug: suggestion.slug,
        // A blank source is stored as none, as the real store's fields do
        sourceName: textOrNull(suggestion.sourceName),
        sourceUrl: textOrNull(suggestion.sourceUrl),
        externalId: suggestion.externalId,
        contentHash: suggestion.contentHash,
        agentRunId: filing.agentRunId,
        sourceRunId: filing.sourceRunId,
        versions: [version],
        live: filing.publish ? version : null,
      })
      return { status: 'stored', id, published: filing.publish }
    },
  }
}

function deskOf<Suggestion extends SuggestedItem, Draft extends Pictured, Changes>(
  shop: Shop<Suggestion, Draft, Changes>,
): Suggestions<Suggestion, Draft, Changes>['desk'] {
  const { items, save, act } = shop
  /** Whether the version a caller names is no longer the latest of an item the store has. */
  const isStale = (id: ItemId, version: string | undefined) => {
    const item = items.get(id)
    return (
      item !== undefined &&
      version !== undefined &&
      shop.readOf(item).state.latestVersion !== version
    )
  }
  return {
    async read(id) {
      const item = items.get(id)
      return item ? shop.readOf(item) : null
    },

    async waiting(limit) {
      // Ids are numbers as text in the order the items were stored: the newest has the highest
      return [...items.values()]
        .filter((item) => item.live === null && latestOf(item).moderationStatus === 'suggested')
        .sort((a, b) => Number(b.id) - Number(a.id))
        .slice(0, listLimit(limit))
        .map((item) => ({ id: item.id, title: latestOf(item).draft.title }))
    },

    async markdownOf(body) {
      return markdownOf(body)
    },

    async publish(id, { decision, approve, sourceRunId, version }) {
      if (isStale(id, version)) return { status: 'stale' }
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

    async confirmLive(id, { decision, version }) {
      const item = items.get(id)
      if (!item) return { status: 'stale' }
      // As the real store reads the history: the version below the one that publish wrote
      const newest = [...item.versions].reverse()
      const endsWithIt = (at: number) => lastDecision(newest[at]?.publishDecision) === decision
      const at = newest.findIndex(
        (v, i) => v.status === 'published' && endsWithIt(i) && !endsWithIt(i + 1),
      )
      const below = at >= 0 ? newest[at + 1] : undefined
      if (shop.historyUnreadable || below === undefined) return { status: 'liveUnreviewed' }
      if (below.id === version) return { status: 'confirmed' }
      // Someone published another version just before: it stays live as they published it
      if (below.status === 'published') return { status: 'stale' }
      if (item.live) {
        save(item, { status: 'draft', moderationStatus: 'suggested' }, TAKEN_BACK_UNREVIEWED)
        item.live = null
      }
      return { status: 'stale' }
    },

    async takeBack(id, { decision, version }) {
      if (isStale(id, version)) return { status: 'stale' }
      return act(id, (item) => {
        const answer = save(item, { status: 'draft', moderationStatus: 'suggested' }, decision)
        item.live = null
        return answer
      })
    },

    async saveDraft(id, changes, { decision, versionOnly, version }) {
      if (isStale(id, version)) return { status: 'stale' }
      return act(id, (item) => {
        // A full save is for an item that is not live: on a live one it would change the site
        if (!versionOnly && item.live) return { status: 'refused' }
        const draft = shop.applyChanges(latestOf(item).draft, changes)
        // A revision of a live item waits as a draft; its live version is untouched
        return save(item, { draft, ...(versionOnly ? { status: 'draft' as const } : {}) }, decision)
      })
    },
  }
}

function publishedOf<Suggestion extends SuggestedItem, Draft extends Pictured, Changes>(
  shop: Shop<Suggestion, Draft, Changes>,
): Suggestions<Suggestion, Draft, Changes>['published'] {
  return {
    async fromRuns(runIds) {
      return shop
        .publishedNow()
        .filter(
          ({ item }) =>
            runIds.includes(item.agentRunId) ||
            (item.sourceRunId !== null && runIds.includes(item.sourceRunId)),
        )
        .map(({ item, title }) => ({
          id: item.id,
          title,
          agentRunId: item.agentRunId,
          sourceRunId: item.sourceRunId,
        }))
    },

    async among(ids) {
      return shop
        .publishedNow()
        .filter(({ item }) => ids.includes(item.id))
        .map(({ item, title }) => ({ id: item.id, title }))
    },
  }
}

/**
 * A store of suggestions for use-case tests; `testing/suggestionsContract.ts` holds it to the real
 * one. Ids are numbers as text, in the order the items were stored.
 */
export function inMemorySuggestions<
  Suggestion extends SuggestedItem,
  Draft extends Pictured,
  Changes,
>(
  options: InMemorySuggestionsOptions<Suggestion, Draft, Changes>,
): Suggestions<Suggestion, Draft, Changes> {
  const shop = shopOf(options)
  return { intake: intakeOf(shop), desk: deskOf(shop), published: publishedOf(shop) }
}

/** A store of suggested posts. */
export const inMemoryPostSuggestions = (
  options: Partial<InMemorySuggestionsOptions<SuggestedPost, PostDraft, PostChanges>> = {},
) => inMemorySuggestions({ toDraft: postDraftOf, ...options })

/** A store of suggested events. */
export const inMemoryEventSuggestions = (
  options: Partial<InMemorySuggestionsOptions<SuggestedEvent, EventDraft, EventChanges>> = {},
) => inMemorySuggestions({ toDraft: eventDraftOf, ...options })
