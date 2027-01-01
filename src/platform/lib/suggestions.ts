/*
 * The suggestion contract (decision 0026 §1.5 and §3.2, item 23, #1870): how AI agent access files
 * a suggested event or post for staff to review, and how it acts on an item the owner names. It
 * belongs to no one area: Events and News each bind one, and AI agent access uses them, so it never
 * writes their tables itself (rule D3). Pure types in the site's words: no collection slug, stored
 * status field, query, access flag or request object appears here. Ids are the kernel's opaque
 * `ItemId`; text bodies are the opaque `RichTextValue`. `testing/suggestionsContract.ts` holds every
 * store to it, and `testing/inMemorySuggestions.ts` is the fake use-case tests take.
 */

import type { RichTextValue } from './content'
import type { EventLocationType } from './eventLocation'
import type { ItemId } from './itemId'
import type { Audience, ModerationStatus } from './reviewQueue'

/** What is suggested: the fields every suggested event or post has, as the agent sent them. */
export type SuggestedItem = {
  title: string
  slug: string
  /** The card text. */
  summary: string
  body: RichTextValue
  categoryIds: readonly ItemId[]
  /** The picture the suggestion starts with, or `null` for the site's placeholder. */
  imageId: ItemId | null
  sourceName: string
  sourceUrl: string
  /** The source's own id for the item: how a second sighting of it is recognised. */
  externalId: string
  /** A fingerprint of its substance: how the same item from another source is recognised. */
  contentHash: string
  /** Who it is for: none, one or several, as the agent chose them. */
  audience: readonly Audience[]
}

/** A suggested event: the day and the times as `toEventSchedule` (AI agent access) gives them. */
export type SuggestedEvent = SuggestedItem & {
  day: string
  timeStart: string | null
  timeEnd: string | null
  venue: string
  address: string | null
}

/** How a suggestion is filed: decided by the caller's publish rule before it asks the store. */
export type Filing = {
  /** Whether to publish it now; the store answers what it did. */
  publish: boolean
  /** The text recorded for staff: why it was published or held. */
  decision: string
  /** The run that suggested it. */
  agentRunId: string
  /** The run it was reviewed from, when there is one. */
  sourceRunId: string | null
}

/** What was wrong with the Markdown of a body, for the caller to word. */
export type BodyProblems = {
  /** Tags the editor refuses, each with its reason. */
  refused: readonly { tag: string; reason: string }[]
  /** Tags that could not be read, by name and how many. */
  unread: readonly { tag: string; count: number }[]
}

/** The body read from Markdown, or the problems found: never both, and no body with a problem. */
export type BodyReading = { ok: true; body: RichTextValue } | { ok: false; problems: BodyProblems }

/** What storing a suggestion did. */
export type StoreAnswer =
  /** `published` is what was stored, not what was asked. */
  | { status: 'stored'; id: ItemId; published: boolean }
  /** The store already holds this source id or fingerprint. */
  | { status: 'duplicate' }
  /** The store's own checks refuse the item. */
  | { status: 'refused' }

/** The way in for new suggested items. Any failure other than these answers rejects. */
export type SuggestionIntake<Suggestion extends SuggestedItem> = {
  /** The body from Markdown, or the problems found. */
  readBody(markdown: string): Promise<BodyReading>

  /**
   * The id of the item stored with this source id, or with this fingerprint when one is given;
   * `null` when there is none. Held drafts count, and only the id comes back.
   */
  findStored(by: { externalId: string; contentHash?: string }): Promise<ItemId | null>

  /** Stores the suggestion as the caller and files it as `filing` says. */
  store(suggestion: Suggestion, filing: Filing): Promise<StoreAnswer>
}

/**
 * Where an item stands in review, as the rules need it (the fields of `ItemState` and
 * `RevisionState` in AI agent access, declared here so those rules can use this type later).
 */
export type ReviewState = {
  /** `published` while a version is live. */
  liveStatus: 'draft' | 'published'
  /** The latest version's status: `draft` while a revision waits. */
  latestStatus: 'draft' | 'published'
  /** The review status of the latest version; `null` for content staff wrote themselves. */
  moderationStatus: ModerationStatus | null
  /** The latest version's title, and the live version's. */
  title: string
  liveTitle: string
  /** What was recorded for staff on the latest version, one decision per line (`decisionRecord.ts`). */
  publishDecision: string | null
  /** The record of the version saved just before the latest, `null` when none is known. */
  previousDecision: string | null
  /** Whether the version before the latest could be read. */
  previousVersionKnown: boolean
  /**
   * The latest version, as an opaque token: every save gives a new one, so a judgment bound to it
   * is stale once anything changes. It is the version whose title and body were read with it. A
   * store with no transactions can still give a save's other fields (lists, relationships) half
   * written, when the save lands as they are read. `null` when the store can't be sure of the
   * version: its history could not be read, kept changing while it was read, or can't tell which
   * of its latest saves came last, or the content read was not the latest version's.
   */
  latestVersion: string | null
}

/** Where an item came from, as it was filed; every field is `null` for content staff wrote themselves. */
export type Provenance = {
  sourceName: string | null
  sourceUrl: string | null
  /** The source's own id for the item. */
  externalId: string | null
  /** The run that suggested it. */
  agentRunId: string | null
}

/** What the latest draft of any item holds: what the owner's tool reads and may change. */
export type ItemDraft = {
  title: string
  summary: string
  previewTitle: string | null
  previewSummary: string | null
  body: RichTextValue
  coverId: ItemId | null
  previewImageId: ItemId | null
  /** Read only: a change cannot set it. */
  categoryIds: readonly ItemId[]
}

/** A post's draft: an item's and the last day, `YYYY-MM-DD`, it is current news, `null` for none. */
export type PostDraft = ItemDraft & { currentUntil: string | null }

/** An event's draft: an item's and the day, the times, where to register and how people take part. */
export type EventDraft = ItemDraft & {
  day: string
  timeStart: string | null
  timeEnd: string | null
  registrationUrl: string | null
  locationType: EventLocationType | null
}

/** What a save may change: any field of the draft but its categories. */
export type PostChanges = Partial<Omit<PostDraft, 'categoryIds'>>
export type EventChanges = Partial<Omit<EventDraft, 'categoryIds'>>

/** An item the owner names, as the review rules read it. */
export type ReviewedItem<Draft> = {
  state: ReviewState
  slug: string | null
  draft: Draft
  /** The two pictures of the live version; both `null` while nothing is live. */
  livePictures: { coverId: ItemId | null; previewImageId: ItemId | null }
  /**
   * Every field in which the latest version differs from the live one, by the store's own names,
   * fields the draft above doesn't carry included (#2208); `null` while nothing is live, or when
   * the latest version isn't known (`latestVersion`).
   */
  differsFromLive: readonly string[] | null
  provenance: Provenance
}

/** An item by its id and the title of its latest version. */
export type ListedItem = { id: ItemId; title: string }

/**
 * What a save did. `refreshed` is false when the item was saved but a step after saving failed
 * (the save threw after the row was written, recognised by the recorded decision); the change
 * stands, and the search index may lag until the item is next saved. `refused` changes nothing.
 */
export type SaveAnswer =
  { status: 'saved'; slug: string | null; refreshed: boolean } | { status: 'refused' }

/**
 * What publishing did: a save's answer; `stale` when the caller named the version it read and
 * another version is the latest, or went live in its place (`LiveCheck`); or `liveUnreviewed` when
 * the item went live and the version named can't be confirmed as the one live, nor the item taken
 * back.
 */
export type PublishAnswer = SaveAnswer | LiveCheck

/**
 * What taking back or saving a draft did: a save's answer, or `stale` when the version named is no
 * longer the latest.
 */
export type VersionedSaveAnswer = SaveAnswer | { status: 'stale' }

/**
 * What `confirmLive` found of a publish that named a version: `confirmed` when it went live from
 * that version; `stale` when it didn't, and none of the item stays live but what someone published
 * just before (left as they published it); `liveUnreviewed` when it can't tell which version went
 * live, or another one did and taking the item back failed: then the item may be live with a
 * version nobody reviewed, the store has logged it as an error, and the caller asks again later.
 */
export type LiveCheck = { status: 'confirmed' } | { status: 'stale' } | { status: 'liveUnreviewed' }

/** The way to act on an item the owner names, once the caller's rules have allowed it. */
export type ReviewDesk<Draft, Changes> = {
  /** The item, or `null` for an id the store never gave; a read that fails throws, never `null`. */
  read(id: ItemId): Promise<ReviewedItem<Draft> | null>

  /**
   * The suggestions waiting for review, newest filed first, each once: items whose latest version
   * is `suggested` and of which nothing is live. At most `limit` of them and never more than
   * `MAX_LIST_LIMIT` (`paging.ts`), none for a `limit` below one or not a finite number.
   */
  waiting(limit: number): Promise<ListedItem[]>

  /**
   * A body as Markdown, in the tags `SuggestionIntake.readBody` reads (charts, fact tabs and their
   * timelines, section tabs), so reading it back gives the same blocks, links and text. Text
   * formatting Markdown has no mark for (underline, subscript, superscript, alignment, indent) can
   * be lost; anything else it can't write whole is rejected: a block with no Markdown form, a link
   * it would write with no address or can't read back, or a node it can't read.
   */
  markdownOf(body: RichTextValue): Promise<string>

  /**
   * Makes the latest draft live; `approve` also takes it out of the review queue. With `version`
   * (a `latestVersion` the caller read), only that version: when another is the latest it answers
   * `stale` and changes nothing; once written, it answers as `confirmLive` finds, so a save that
   * landed between the check and the write and went live is taken back at once. It throws only
   * before its write: anything failing after it answers `liveUnreviewed`.
   */
  publish(
    id: ItemId,
    how: { decision: string; approve: boolean; sourceRunId?: string; version?: string },
  ): Promise<PublishAnswer>

  /**
   * Which version the publish recorded with `decision` put live, asked of the version history: the
   * version right below the one that publish wrote. When it is `version`, unchanged, `confirmed`.
   * When it is a version someone else published, the item stays live as they published it, `stale`.
   * Any other version is `stale` too, and an item still live is taken back to the review queue at
   * once, with a fixed line (`TAKEN_BACK_UNREVIEWED`). A history that can't be read, or that
   * doesn't show that publish's version and the one below it, answers `liveUnreviewed`, as does a
   * take-back that fails. An id that names nothing is `stale`. Never throws.
   */
  confirmLive(id: ItemId, how: { decision: string; version: string }): Promise<LiveCheck>

  /**
   * Returns a published item to the review queue as a draft. With `version` (a `latestVersion` the
   * caller read), only while that version is the latest: otherwise it answers `stale` and changes
   * nothing, so a save that landed since the caller read the item is not taken back (#1977). It
   * narrows that window rather than closing it: a save landing between the store's own read and its
   * write is taken back with the item.
   */
  takeBack(id: ItemId, how: { decision: string; version?: string }): Promise<VersionedSaveAnswer>

  /**
   * Saves changes to the latest draft. With `versionOnly`, the live version stays as it was and
   * only a draft version is saved: a revision waiting to go live. Without it, the item must not be
   * live: a full save on a live item answers `refused` and changes nothing, so a save can never
   * put a change on the site or take the item off it (take it back, or save a version only).
   * With `version` (a `latestVersion` the caller read), only while that version is the latest:
   * otherwise it answers `stale` and changes nothing (#2208); as for `takeBack`, a save landing
   * between the store's own read and its write is not seen.
   */
  saveDraft(
    id: ItemId,
    changes: Changes,
    how: { decision: string; versionOnly: boolean; version?: string },
  ): Promise<VersionedSaveAnswer>
}

/** A published item, as the run log names it. */
export type PublishedItem = ListedItem

/** A published item and the runs it names. */
export type PublishedByRun = PublishedItem & {
  agentRunId: string | null
  sourceRunId: string | null
}

/** What the run log reads: only items published now. */
export type PublishedItems = {
  /** The published items that name one of these runs, as the run that suggested them or the run they were reviewed from. */
  fromRuns(runIds: readonly string[]): Promise<PublishedByRun[]>

  /** Which of these ids are published now. */
  among(ids: readonly ItemId[]): Promise<PublishedItem[]>
}

/** The three together: what each area (Events, News) binds for AI agent access. */
export type Suggestions<Suggestion extends SuggestedItem, Draft, Changes> = {
  intake: SuggestionIntake<Suggestion>
  desk: ReviewDesk<Draft, Changes>
  published: PublishedItems
}
