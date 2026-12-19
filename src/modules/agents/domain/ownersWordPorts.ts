import type {
  EventChanges,
  EventDraft,
  ItemId,
  PostChanges,
  PostDraft,
  ReviewDesk,
} from '@/platform/lib'

import type { Caller } from './caller'
import type { RunLog } from './ports'
import type { SUGGESTION_COLLECTIONS } from './suggestion'

/*
 * Publishing on the owner's word (#1659, #1934): the owner names an item in chat and his AI tool
 * publishes it, or takes back what it published. The flows reach the item only through the review
 * desk of the suggestion contract its area binds, each only through the methods it calls.
 */

/** A kind of item the owner may name: the tools' `collection` argument. */
export type OwnersWordCollection = (typeof SUGGESTION_COLLECTIONS)[number]

/** The review desks, by collection, cut down to the methods named (least privilege). */
export type OwnersWordDesks<Method extends keyof ReviewDesk<PostDraft, PostChanges>> = {
  posts: Pick<ReviewDesk<PostDraft, PostChanges>, Method>
  events: Pick<ReviewDesk<EventDraft, EventChanges>, Method>
}

/** The item the owner named, as the tool's checked arguments give it. */
export type NamedItem = {
  collection: OwnersWordCollection
  id: ItemId
  /** The item's exact title, as the owner named it, so the right item is changed. */
  title: string
}

/** A publish the owner asked for, which may name the run the item was reviewed from (#1698). */
export type PublishRequest = NamedItem & { sourceRunId?: string }

/** What went live: the item, and its slug when the store knows one. */
export type Published = {
  status: 'published'
  collection: OwnersWordCollection
  id: ItemId
  slug: string | null
}

/** What was taken back, and whether the steps after saving ran (`refreshed`). */
export type TakenBack = {
  status: 'unpublished'
  collection: OwnersWordCollection
  id: ItemId
  refreshed: boolean
}

/**
 * Why nothing changed, each refusal one answer whatever the reason behind it, so a reply never says
 * whether an id exists: not the owner's connection (`not-allowed`); no such item waiting in the
 * review queue, or a source run the caller may not name (`not-publishable`); nothing this tool
 * published and nobody saved since (`not-taken-back`); a `[picture: name]` line left in the text,
 * with the words the picture rules give it (`picture-line`); or a save the store would not make
 * (`not-saved`).
 */
export type OwnersWordRefusal =
  | { refused: 'not-allowed' }
  | { refused: 'not-publishable' }
  | { refused: 'not-taken-back' }
  | { refused: 'picture-line'; problem: string }
  | { refused: 'not-saved' }

/** The stores publishing reads and writes: the desks' `read` and `publish`, and the run log's owner read. */
export type PublishStores = {
  desks: OwnersWordDesks<'read' | 'publish'>
  runLog: Pick<RunLog, 'ownerOf'>
}

/** The stores a take-back reads and writes: the desks' `read` and `takeBack`, nothing else. */
export type TakeBackStores = { desks: OwnersWordDesks<'read' | 'takeBack'> }

/** The flows the two tools on the owner's word ask of the core, bound to one request by `cms.ts`. */
export type OwnersWordFlows = {
  publishItem(
    caller: Caller | null,
    request: PublishRequest,
  ): Promise<Published | OwnersWordRefusal>
  unpublishItem(caller: Caller | null, request: NamedItem): Promise<TakenBack | OwnersWordRefusal>
}
