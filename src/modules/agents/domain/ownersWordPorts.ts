import type {
  BodyProblems,
  BodyReading,
  CategoryStore,
  EventLocationType,
  ItemId,
} from '@/platform/lib'

import type { BillRatesChange } from './billRates'
import type { Caller } from './caller'
import type { PictureLibrary, RunLog } from './ports'
import type { LinkReplacement } from './replaceLinks'
import type { TextReplacement } from './replaceText'
import type { ReviewDesks } from './reviewDesks'
import type { SUGGESTION_COLLECTIONS } from './suggestion'

/*
 * Acting on the owner's word (#1659, #1934, #1935): the owner names an item in chat, or his standing
 * permission covers it (decision 0032), and his AI tool
 * publishes it, takes back what it published, drafts a revision of a live item, or puts library
 * pictures on a held draft or a pending revision. The flows reach the item only through the review
 * desk of the suggestion contract its area binds, each only through the methods it calls.
 */

/** A kind of item the owner may name: the tools' `collection` argument. */
export type OwnersWordCollection = (typeof SUGGESTION_COLLECTIONS)[number]

/** The item the owner named, as the tool's checked arguments give it. */
export type NamedItem = {
  collection: OwnersWordCollection
  id: ItemId
  /** The item's exact title, as the owner named it, so the right item is changed. */
  title: string
}

/** A publish the owner asked for, which may name the run the item was reviewed from (#1698). */
export type PublishRequest = NamedItem & { sourceRunId?: string }

/**
 * The fields a revision may change (#1488), as the tool's checked arguments give them: the day,
 * times, registration link and how people take part only on an event, and the last current day and
 * the rates of a tax bill only on a post, which the tool's schema enforces.
 */
export type RevisionChanges = {
  title?: string
  summary?: string
  /** The whole new text, in Markdown. */
  bodyMarkdown?: string
  /** Links fixed in the current text, by address and words; never with `bodyMarkdown`. */
  replaceLinks?: readonly LinkReplacement[]
  /** Exact words changed in the current text (#2208); never with `bodyMarkdown`. */
  replaceText?: readonly TextReplacement[]
  /** The rates of one year of the tax bill in a post's text (#2285); never with `bodyMarkdown`. */
  billRates?: BillRatesChange
  startsAt?: string
  /** With `startsAt`: an end on the same day, or `null` for none. */
  endsAt?: string | null
  allDay?: boolean
  registrationUrl?: string | null
  /** How people take part in an event (#2256). */
  locationType?: EventLocationType
  /** The last day, `YYYY-MM-DD`, a post is current news (#2189), or `null` for none. */
  activeUntil?: string | null
}

/**
 * A revision the owner asked for, of the live item named by its exact live title. It is added to a
 * revision already pending only when `addToPending` says so (#2208).
 */
export type RevisionRequest = NamedItem & { changes: RevisionChanges; addToPending?: boolean }

/** Pictures the owner asked for, by library name: the first is the cover; an empty list takes them out. */
export type PicturesRequest = NamedItem & { pictures: readonly string[] }

/** What went live: the item, its slug when the store knows one, and the account that acted. */
export type Published = {
  status: 'published'
  collection: OwnersWordCollection
  id: ItemId
  slug: string | null
  by: ItemId
}

/** What was taken back, whether the steps after saving ran (`refreshed`), and who acted. */
export type TakenBack = {
  status: 'unpublished'
  collection: OwnersWordCollection
  id: ItemId
  refreshed: boolean
  by: ItemId
}

/**
 * A revision drafted: the fields this call named, every field in which the revision differs from the
 * live version (`null` when it could not be read back), the title it now goes by, and the account
 * that acted.
 */
export type RevisionDrafted = {
  status: 'revision-drafted'
  collection: OwnersWordCollection
  id: ItemId
  title: string
  changed: string[]
  differsFromLive: readonly string[] | null
  by: ItemId
}

/** Pictures set: the cover (`null` when they were taken out), the names placed in the text, and who acted. */
export type PicturesSet = {
  status: 'pictures-set'
  collection: OwnersWordCollection
  id: ItemId
  cover: string | null
  inText: string[]
  by: ItemId
}

/**
 * Why nothing changed, each refusal one answer whatever the reason behind it, so a reply never says
 * whether an id exists: not the owner's connection (`not-allowed`); no such item waiting in the
 * review queue, or a source run the caller may not name (`not-publishable`); nothing this tool
 * published and nobody saved since (`not-taken-back`); no live item that can take a revision
 * (`not-revisable`); a revision already pending the call didn't ask to add to, with the fields it
 * changes (`pending`); no held draft or pending revision to put pictures on (`not-a-held-draft`); a
 * `[picture: name]` line left in the text or where no picture can go, with the words the picture
 * rules give it (`picture-line`); a new body the area's reader can't read, with its problems
 * (`body`); changes the item can't take, with the words the revision rules give it (`changes`); a
 * list of pictures the library or the text can't take (`pictures`); an item saved since it was
 * read (`stale`); or a save the store would not
 * make (`not-saved`).
 */
export type OwnersWordRefusal =
  | { refused: 'not-allowed' }
  | { refused: 'not-publishable' }
  | { refused: 'not-taken-back' }
  | { refused: 'not-revisable' }
  | { refused: 'pending'; differsFromLive: readonly string[] | null }
  | { refused: 'not-a-held-draft' }
  | { refused: 'picture-line'; problem: string }
  | { refused: 'body'; problems: BodyProblems }
  | { refused: 'changes'; problem: string }
  | { refused: 'pictures'; problem: string }
  | { refused: 'stale' }
  | { refused: 'not-saved' }

/** The stores publishing reads and writes: the desks' `read` and `publish`, and the run log's owner read. */
export type PublishStores = {
  desks: ReviewDesks<'read' | 'publish'>
  runLog: Pick<RunLog, 'ownerOf'>
}

/** The stores a take-back reads and writes: the desks' `read` and `takeBack`, nothing else. */
export type TakeBackStores = { desks: ReviewDesks<'read' | 'takeBack'> }

/** How the area that owns an item reads a body written in Markdown, by collection: it stores nothing. */
export type BodyReaders = {
  [Collection in OwnersWordCollection]: (markdown: string) => Promise<BodyReading>
}

/** The stores a revision reads and writes: the desks' `read` and `saveDraft`, and the body readers. */
export type RevisionStores = { desks: ReviewDesks<'read' | 'saveDraft'>; bodies: BodyReaders }

/**
 * The stores placing pictures reads and writes: the desks' `read` and `saveDraft`, the approved
 * library, and the categories' lineage for the default picture.
 */
export type PicturesStores = {
  desks: ReviewDesks<'read' | 'saveDraft'>
  library: PictureLibrary
  categories: Pick<CategoryStore, 'findLineage'>
}

/** The flows the four tools on the owner's word ask of the core, bound to one request by `cms.ts`. */
export type OwnersWordFlows = {
  publishItem(
    caller: Caller | null,
    request: PublishRequest,
  ): Promise<Published | OwnersWordRefusal>
  unpublishItem(caller: Caller | null, request: NamedItem): Promise<TakenBack | OwnersWordRefusal>
  draftRevision(
    caller: Caller | null,
    request: RevisionRequest,
  ): Promise<RevisionDrafted | OwnersWordRefusal>
  setPictures(
    caller: Caller | null,
    request: PicturesRequest,
  ): Promise<PicturesSet | OwnersWordRefusal>
}
