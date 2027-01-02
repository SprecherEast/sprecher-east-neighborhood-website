import type { ItemId } from '@/platform/lib'

import type { Caller } from './caller'
import type {
  FollowUpItem,
  FollowUpStatus,
  ListedFollowUp,
  MilestoneFacts,
  NewFollowUp,
  OpenFollowUp,
  StoredTimelineFollowUp,
  TimelineFollowUp,
} from './followUps'

/*
 * The follow-ups list's ports (#2284): what its tools, its hourly job and the items' delete hooks
 * ask of the core, and what the core asks of the store.
 */

/** What a look changes: when to look next, what was found, or that nothing is left to do. */
export type FollowUpChanges = Partial<
  Pick<NewFollowUp, 'nextLook' | 'expected' | 'lookAt' | 'note'> & { status: FollowUpStatus }
>

/** One entry of a save: a new follow-up, or a look at one already on the list. */
export type FollowUpEntry = ({ id: null } & NewFollowUp) | ({ id: ItemId } & FollowUpChanges)

/** What became of an entry, in the order sent. */
export type SavedFollowUp = { status: 'added' | 'already-listed' | 'updated'; id: ItemId }

/**
 * A save refused whole, naming the entry (from 0): it names an item that isn't published
 * (`no-item`), or a follow-up that isn't on the list (`no-follow-up`). Nothing was stored.
 */
export type FollowUpRefusal = { refused: 'no-item' | 'no-follow-up' | 'not-allowed'; entry: number }

/** The follow-ups' store on one request. */
export type FollowUpStore = {
  /** Every open follow-up. */
  open(): Promise<OpenFollowUp[]>
  exists(id: ItemId): Promise<boolean>
  /** Whether a visitor can read the item. */
  isPublished(item: FollowUpItem): Promise<boolean>
  add(followUp: NewFollowUp | TimelineFollowUp): Promise<ItemId>
  /** Keeps a look: the changes, and `at` as when it was last looked at. */
  look(id: ItemId, changes: FollowUpChanges, at: string): Promise<void>
  /** Every timeline's own follow-up, handled ones too. */
  ofTimelines(): Promise<StoredTimelineFollowUp[]>
  /** Corrects what a timeline's own follow-up takes from its milestone; it isn't a look. */
  correct(id: ItemId, facts: MilestoneFacts): Promise<void>
  /** Every follow-up of an item, handled ones too. */
  ofItem(item: FollowUpItem): Promise<ItemId[]>
  /** Removes those still there; one already gone is no failure. */
  remove(ids: readonly ItemId[]): Promise<void>
}

/** What the two tools ask of the core (`cms/tools/followUps.ts`). */
export type FollowUpFlows = {
  /** The open follow-ups, due first; `null` for a caller that may not read them. */
  findFollowUps(caller: Caller | null): Promise<{ today: string; items: ListedFollowUp[] } | null>
  saveFollowUps(
    caller: Caller | null,
    entries: readonly FollowUpEntry[],
  ): Promise<{ saved: SavedFollowUp[] } | FollowUpRefusal>
}

/** What one pass of the hourly job changed. */
export type SyncedFollowUps = { added: number; corrected: number; removed: number }

/** What the site itself does to the list: its hourly job and the items' delete hooks. */
export type FollowUpUpkeep = {
  /** Brings the list in line with every published timeline. */
  syncTimelines(): Promise<SyncedFollowUps>
  /** An item's follow-ups, asked just before it is deleted, and letting go of them just after. */
  followUpsOf(item: FollowUpItem): Promise<ItemId[]>
  forget(ids: readonly ItemId[]): Promise<void>
}
