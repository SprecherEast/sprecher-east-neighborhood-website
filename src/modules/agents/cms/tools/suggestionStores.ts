import type { PayloadRequest } from 'payload'

import type {
  EventChanges,
  EventDraft,
  PostChanges,
  PostDraft,
  PublishedItems,
  ReviewDesk,
  SuggestedEvent,
  SuggestedItem,
  SuggestionIntake,
  Suggestions,
} from '@/platform/lib'

/**
 * The suggestion contract each area binds (decision 0026 §3.2, #1872), by the collection an agent
 * names: News's for `posts`, Events's for `events`. `payload.config.ts`, the composition root,
 * passes them to `createMcpOptions`, so this area files a suggestion, and acts on an item the owner
 * names (#1873), without writing either area's table itself (rule D3). Each is built per request,
 * since the store acts for its caller.
 */
export type SuggestionStores = {
  posts: (req: PayloadRequest) => Suggestions<SuggestedItem, PostDraft, PostChanges>
  events: (req: PayloadRequest) => Suggestions<SuggestedEvent, EventDraft, EventChanges>
}

/**
 * Only the way in for new items, by collection: all `submitSuggestion` may reach. The review desk
 * (publish, take back, save, with access bypassed) is left out, so the suggest-scope tool can't
 * reach it, whatever it is given (least privilege).
 */
export type SuggestionIntakes = {
  posts: (req: PayloadRequest) => SuggestionIntake<SuggestedItem>
  events: (req: PayloadRequest) => SuggestionIntake<SuggestedEvent>
}

/** The intakes of these contracts, and nothing else of them. */
export const intakesOf = (stores: SuggestionStores): SuggestionIntakes => ({
  posts: (req) => stores.posts(req).intake,
  events: (req) => stores.events(req).intake,
})

/** A method of the review desk, by name. */
export type DeskMethod = keyof ReviewDesk<PostDraft, PostChanges>

/**
 * A desk as a tool on the owner's word reads it, whichever collection is named: an event's draft is
 * a post's with its day, times and registration link, and its changes may name those too.
 */
export type OwnersDesk<Method extends DeskMethod> = Pick<
  ReviewDesk<PostDraft & Partial<EventDraft>, EventChanges>,
  Method
>

/**
 * The review desks, by collection, cut down to the methods named: all a tool on the owner's word
 * may reach (least privilege, as `intakesOf`). Each desk writes as the server with access bypassed,
 * so the tool checks the owner's connection and the review rules before any call.
 */
export type DeskReach<Method extends DeskMethod> = {
  posts: (req: PayloadRequest) => Pick<ReviewDesk<PostDraft, PostChanges>, Method>
  events: (req: PayloadRequest) => Pick<ReviewDesk<EventDraft, EventChanges>, Method>
}

/** Only the named methods of a part of a contract, each still called on its own part. */
function partOf<Part extends object, Method extends keyof Part>(
  whole: Part,
  methods: readonly Method[],
): Pick<Part, Method> {
  const part: Partial<Pick<Part, Method>> = {}
  for (const method of methods) {
    const call = whole[method]
    if (typeof call !== 'function') {
      throw new Error(`The suggestion contract has no ${String(method)}.`)
    }
    part[method] = call.bind(whole)
  }
  return part as Pick<Part, Method>
}

/** The review desks of these contracts, with only the methods named, and nothing else of them. */
export const desksOf = <Method extends DeskMethod>(
  stores: SuggestionStores,
  methods: readonly Method[],
): DeskReach<Method> => ({
  posts: (req) => partOf(stores.posts(req).desk, methods),
  events: (req) => partOf(stores.events(req).desk, methods),
})

/** The desk of the collection an agent names, read as `OwnersDesk`. */
export const deskFor = <Method extends DeskMethod>(
  reach: DeskReach<Method>,
  req: PayloadRequest,
  collection: 'posts' | 'events',
): OwnersDesk<Method> => (collection === 'posts' ? reach.posts(req) : reach.events(req))

/**
 * The published reads of each content type, by collection: all the run log may reach (#1874). It
 * reads only what is published now, to tell which runs led to something, and never files, stores
 * or acts on an item.
 */
export type PublishedReach = {
  events: (req: PayloadRequest) => PublishedItems
  posts: (req: PayloadRequest) => PublishedItems
}

/**
 * The content types the run log reads, in its order, fixed here rather than taken from the object
 * it is handed, so a wider object can't widen what is read. Events come first, as the run log
 * listed them before, so a run's keeper text names its items in the same order.
 */
export const PUBLISHED_TYPES = [
  'events',
  'posts',
] as const satisfies readonly (keyof PublishedReach)[]

/** The run log's two reads of these contracts, `fromRuns` and `among`, and nothing else of them. */
export const publishedOf = (stores: SuggestionStores): PublishedReach => ({
  events: (req) => partOf(stores.events(req).published, ['fromRuns', 'among']),
  posts: (req) => partOf(stores.posts(req).published, ['fromRuns', 'among']),
})

/** How the area that owns an item reads a body written in Markdown, by collection. */
export type BodyReaders = {
  posts: (req: PayloadRequest) => SuggestionIntake<SuggestedItem>['readBody']
  events: (req: PayloadRequest) => SuggestionIntake<SuggestedEvent>['readBody']
}

/** The intakes' body readers alone: reading Markdown stores nothing. */
export const bodyReadersOf = (stores: SuggestionStores): BodyReaders => ({
  posts: (req) => partOf(stores.posts(req).intake, ['readBody']).readBody,
  events: (req) => partOf(stores.events(req).intake, ['readBody']).readBody,
})
