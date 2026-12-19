import type { EventChanges, EventDraft, PostChanges, PostDraft, ReviewDesk } from '@/platform/lib'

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
 * One desk, whichever collection the caller named, cut down to the methods named: an event's draft
 * is a post's with its day, times and registration link, and its changes may name those too.
 */
export type AnyCollectionDesk<Method extends DeskMethod> = Pick<
  ReviewDesk<PostDraft & Partial<EventDraft>, EventChanges>,
  Method
>
