/**
 * Publishing on the owner's word (#1659): the owner names an item in chat and his AI tool
 * publishes it through the agent address. The server can't hear the chat, so these rules keep
 * the tool to the narrowest thing that can serve that request: one item still waiting in the
 * review queue, never published, named by its id and its exact title; and taking back only what
 * the tool itself published. Pure rules; `cms/tools/publishItem.ts` applies them.
 */

/** The start of the decision recorded on every item published on request; it marks what can be taken back. */
export const ON_REQUEST_PREFIX = 'Published on request through the AI agent address'

/** The decision recorded on an item published on request: who asked through what, and when. */
export const onRequestDecision = (agentId: number | string, at: Date): string =>
  `${ON_REQUEST_PREFIX} (agent account ${agentId}, ${at.toISOString()}).`

/** The decision recorded on an item taken back to the review queue. */
export const takenBackDecision = (agentId: number | string, at: Date): string =>
  `Taken back to the review queue on request through the AI agent address (agent account ${agentId}, ${at.toISOString()}).`

/** What the tool reads about an item: its live row's status, and its latest draft. */
export type ItemState = {
  /** `_status` of the collection row: `published` while a version is live. */
  liveStatus: unknown
  /** The latest draft's review status and title. */
  moderationStatus: unknown
  title: unknown
  publishDecision: unknown
}

/** One answer for every refusal, so the reply never says whether an id exists or what it holds. */
export const NOT_PUBLISHABLE =
  'Nothing was published: no item with that id and that exact title is waiting in the review queue.'
export const NOT_TAKEN_BACK =
  'Nothing was changed: no item with that id and that exact title was published on request.'

const sameTitle = (stored: unknown, named: string) =>
  typeof stored === 'string' && stored.trim() === named.trim()

/**
 * Whether the named item may be published: it exists, its title is exactly the one named, it is
 * still a suggestion waiting for review, and nothing of it is live. Staff content has no review
 * status and an approved item is already handled, so neither qualifies.
 */
export function canPublish(item: ItemState | null, title: string): boolean {
  if (!item) return false
  return (
    sameTitle(item.title, title) &&
    item.moderationStatus === 'suggested' &&
    item.liveStatus !== 'published'
  )
}

/** Whether the named item may be taken back: it is live and this tool published it. */
export function canTakeBack(item: ItemState | null, title: string): boolean {
  if (!item) return false
  return (
    sameTitle(item.title, title) &&
    item.liveStatus === 'published' &&
    typeof item.publishDecision === 'string' &&
    item.publishDecision.startsWith(ON_REQUEST_PREFIX)
  )
}

/** The site path of a published item. */
export const itemPath = (collection: 'posts' | 'events', slug: string): string =>
  `/${collection}/${encodeURIComponent(slug)}`
