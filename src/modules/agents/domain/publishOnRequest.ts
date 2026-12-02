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

/**
 * Adds a decision to the record kept on an item, one per line, so what the publish rule decided
 * and every publish or take-back on request stay readable together.
 */
export const appendDecision = (previous: unknown, decision: string): string =>
  typeof previous === 'string' && previous.trim() ? `${previous.trimEnd()}\n${decision}` : decision

/** The newest decision in an item's record. */
const lastDecision = (record: unknown): string =>
  typeof record === 'string' ? (record.trimEnd().split('\n').at(-1) ?? '') : ''

/**
 * How long after a publish on request its record still describes the live version. The tool
 * writes the record and the publish in one save, a moment apart; a later save (staff editing or
 * publishing it again) moves the item's save time past this, and it is no longer this tool's to
 * take back.
 */
export const TAKE_BACK_WINDOW_MS = 30_000

/** What the tool reads about an item: its live row's status, and its latest draft. */
export type ItemState = {
  /** `_status` of the collection row: `published` while a version is live. */
  liveStatus: unknown
  /** The latest draft's review status, title, decision record and save time. */
  moderationStatus: unknown
  title: unknown
  publishDecision: unknown
  updatedAt: unknown
}

/** One answer for every refusal, so the reply never says whether an id exists or what it holds. */
export const NOT_PUBLISHABLE =
  'Nothing was published: no item with that id and that exact title is waiting in the review queue.'
export const NOT_TAKEN_BACK =
  'Nothing was changed: no item with that id and that exact title was published on request.'
/** The answer when the named item qualified but the site would not save the change (its own checks failed). */
export const NOT_SAVED =
  'Nothing was changed: the site would not save this item as it stands. Staff can see why in Admin.'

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

/** The time recorded in a decision on request, or null when it holds none. */
const recordedTime = (decision: string): number | null => {
  const at = /, (\S+)\)\.$/.exec(decision)?.[1]
  const time = at ? Date.parse(at) : Number.NaN
  return Number.isNaN(time) ? null : time
}

/**
 * Whether the named item may be taken back: it is live, its newest decision is a publish on
 * request, and nothing has been saved on it since (staff editing or publishing it again).
 */
export function canTakeBack(item: ItemState | null, title: string): boolean {
  if (!item || !sameTitle(item.title, title) || item.liveStatus !== 'published') return false
  const decision = lastDecision(item.publishDecision)
  if (!decision.startsWith(ON_REQUEST_PREFIX)) return false
  const publishedAt = recordedTime(decision)
  const savedAt = typeof item.updatedAt === 'string' ? Date.parse(item.updatedAt) : Number.NaN
  return publishedAt !== null && savedAt - publishedAt <= TAKE_BACK_WINDOW_MS
}
