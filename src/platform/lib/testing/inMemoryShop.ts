import { appendDecision } from '../decisionRecord'
import type { ItemId } from '../itemId'
import type { ModerationStatus } from '../reviewQueue'
import type { ReviewedItem, SaveAnswer, SuggestedItem } from '../suggestions'

/* What the in-memory suggestion store keeps and the helpers its three parts share (#1870). */

/** What the fake keeps of one version of an item. */
export type Version<Draft> = {
  /** Unique in the store: every save makes a version with a new one. */
  id: string
  status: 'draft' | 'published'
  moderationStatus: ModerationStatus | null
  publishDecision: string | null
  draft: Draft
}

/** The pictures a draft carries, which the review rules compare. */
export type Pictured = { title: string; coverId: ItemId | null; previewImageId: ItemId | null }

export type Stored<Draft> = {
  id: ItemId
  slug: string
  sourceName: string | null
  sourceUrl: string | null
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
  /** Reads find no version history: no latest version and no version before it. */
  historyUnreadable?: boolean
  /** The suggestions the store's own checks refuse; a blank title by default. */
  refuses?(suggestion: Suggestion): boolean
}

/** What the three parts of the fake share: the items, the options and the one way to save. */
export type Shop<Suggestion extends SuggestedItem, Draft extends Pictured, Changes> = Required<
  InMemorySuggestionsOptions<Suggestion, Draft, Changes>
> & {
  items: Map<ItemId, Stored<Draft>>
  /** The id of a new version. */
  nextVersion(): string
  /** Saves a new version of the item, with the decision added to its record. */
  save(item: Stored<Draft>, change: Partial<Version<Draft>>, decision: string): SaveAnswer
  /** The item, saved through `change`; refused for an id the store never gave. */
  act(id: ItemId, change: (item: Stored<Draft>) => SaveAnswer): SaveAnswer
  /** The items published now, with the title visitors read. */
  publishedNow(): { item: Stored<Draft>; title: string }[]
  /** The item as the review rules read it. */
  readOf(item: Stored<Draft>): ReviewedItem<Draft>
}

export const latestOf = <Draft>(item: Stored<Draft>) => {
  const latest = item.versions.at(-1)
  if (!latest) throw new Error('an item always has a version')
  return latest
}

export function shopOf<Suggestion extends SuggestedItem, Draft extends Pictured, Changes>(
  options: InMemorySuggestionsOptions<Suggestion, Draft, Changes>,
): Shop<Suggestion, Draft, Changes> {
  const items = new Map<ItemId, Stored<Draft>>()
  const refreshFails = options.refreshFails ?? false
  const historyUnreadable = options.historyUnreadable ?? false
  let versions = 0
  const nextVersion = () => `v${++versions}`
  return {
    applyChanges: (draft, changes) => ({ ...draft, ...changes }),
    refuses: ({ title }) => title.trim() === '',
    ...options,
    refreshFails,
    historyUnreadable,
    items,
    nextVersion,
    save(item, change, decision) {
      const latest = latestOf(item)
      item.versions.push({
        ...latest,
        ...change,
        id: nextVersion(),
        publishDecision: appendDecision(latest.publishDecision, decision),
      })
      return { status: 'saved', slug: item.slug, refreshed: !refreshFails }
    },
    act(id, change) {
      const item = items.get(id)
      return item ? change(item) : { status: 'refused' }
    },
    publishedNow: () =>
      [...items.values()].flatMap((item) =>
        item.live?.status === 'published' ? [{ item, title: item.live.draft.title }] : [],
      ),
    readOf: (item) => readOf(item, { historyUnreadable }),
  }
}

/** The fields of a draft that are not the live version's; a save copies what it doesn't change. */
const fieldsApart = <Draft extends Pictured>(live: Draft, latest: Draft): string[] =>
  Object.entries(latest).flatMap(([field, value]) =>
    value === live[field as keyof Draft] ? [] : [field],
  )

function readOf<Draft extends Pictured>(
  item: Stored<Draft>,
  { historyUnreadable }: { historyUnreadable: boolean },
): ReviewedItem<Draft> {
  const latest = latestOf(item)
  const before = historyUnreadable ? null : (item.versions.at(-2) ?? null)
  const live = item.live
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
      latestVersion: historyUnreadable ? null : latest.id,
    },
    slug: item.slug,
    draft: latest.draft,
    livePictures: {
      coverId: live?.draft.coverId ?? null,
      previewImageId: live?.draft.previewImageId ?? null,
    },
    differsFromLive: live && !historyUnreadable ? fieldsApart(live.draft, latest.draft) : null,
    provenance: {
      sourceName: item.sourceName,
      sourceUrl: item.sourceUrl,
      externalId: item.externalId,
      agentRunId: item.agentRunId,
    },
  }
}
