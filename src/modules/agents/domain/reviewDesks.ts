import type {
  EventChanges,
  EventDraft,
  ItemDraft,
  PostChanges,
  PostDraft,
  ReviewDesk,
} from '@/platform/lib'

/*
 * The review desks this area's flows reach, defined once (#1934): each flow names the methods it
 * calls and gets nothing else of the desk (least privilege). The desk is the suggestion contract's
 * (`ReviewDesk` in `src/platform/lib/suggestions.ts`), bound by News for posts and Events for events.
 */

/** A method of the review desk, by name. */
export type DeskMethod = keyof ReviewDesk<PostDraft, PostChanges>

/** The review desks, by collection, cut down to the methods named. */
export type ReviewDesks<Method extends DeskMethod> = {
  posts: Pick<ReviewDesk<PostDraft, PostChanges>, Method>
  events: Pick<ReviewDesk<EventDraft, EventChanges>, Method>
}

/**
 * A draft as a flow reads it whichever collection the caller named: what every draft holds,
 * a post's last day when it is a post's, and an event's day, times, registration link and how
 * people take part.
 */
export type PostOrEventDraft = ItemDraft & Partial<PostDraft> & Partial<EventDraft>

/**
 * One desk, whichever collection the caller named, cut down to the methods named. It reads either
 * draft, and saves only the changes a post may take too, so an event-only field is never handed to
 * a post's desk: a flow that changes an event's day or times saves through the events desk itself.
 */
export type AnyCollectionDesk<Method extends DeskMethod> = Pick<
  ReviewDesk<PostOrEventDraft, PostChanges>,
  Method
>
