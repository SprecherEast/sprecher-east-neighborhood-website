/**
 * Publishing on the owner's word (#1659): the owner names an item in chat and his AI tool
 * publishes it through the agent address. The server can't hear the chat, so these rules keep
 * the tool to the narrowest thing that can serve that request: one item still waiting in the
 * review queue with nothing of it live, named by its id and its exact title; and taking back only what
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
export const lastDecision = (record: unknown): string =>
  typeof record === 'string' ? (record.trimEnd().split('\n').at(-1) ?? '') : ''

/** Whether an item's record ends with this decision: the save that wrote it went through. */
export const endsWithDecision = (record: unknown, decision: string): boolean =>
  lastDecision(record) === decision

/** What the tool reads about an item: its live row's status, its latest draft, and the version before. */
export type ItemState = {
  /** `_status` of the collection row: `published` while a version is live. */
  liveStatus: unknown
  /** The latest draft's review status, title and decision record. */
  moderationStatus: unknown
  title: unknown
  publishDecision: unknown
  /**
   * The decision record of the version saved just before the latest. Every save of an item adds
   * a version and carries its record forward, so the save that wrote a decision is the only one
   * whose previous version does not end with it.
   */
  previousDecision: unknown
  /**
   * Whether the version saved before the latest was read. The tool's publish always leaves at
   * least two (the suggestion's and its own), so when the history can't be read or holds fewer,
   * a save since can't be ruled out and nothing is taken back.
   */
  previousVersionKnown: boolean
}

/** One answer for every refusal, so the reply never says whether an id exists or what it holds. */
export const NOT_PUBLISHABLE =
  'Nothing was published: no item with that id and that exact title is waiting in the review queue.'
export const NOT_TAKEN_BACK =
  'Nothing was changed: no item with that id and that exact title was published on request.'
/** The answer when the named item qualified but the site would not save the change (its own checks failed). */
export const NOT_SAVED =
  'Nothing was changed: the site would not save this item as it stands. Staff can see why in Admin.'

/**
 * Added to a take-back's answer when the item was saved but refreshing the site afterwards failed:
 * the change stands, and the site catches up on its next refresh.
 */
export const NOT_YET_REFRESHED =
  'Taken back, but the site’s pages or search may still show the item until they next refresh.'

/** Whether a stored title is exactly the one named, spaces at the ends aside. */
export const sameTitle = (stored: unknown, named: string) =>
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

/**
 * Whether the named item may be taken back: it is live, its newest decision is a publish on
 * request, and that publish is its latest save. Any save since (staff editing it, an autosave,
 * publishing it again) adds a newer version that carries the same record, and it is no longer
 * this tool's to take back. Without the version before the latest, that can't be told, so the
 * answer is no.
 */
export function canTakeBack(item: ItemState | null, title: string): boolean {
  if (!item || !item.previousVersionKnown) return false
  if (!sameTitle(item.title, title) || item.liveStatus !== 'published') return false
  const decision = lastDecision(item.publishDecision)
  return (
    decision.startsWith(ON_REQUEST_PREFIX) && !endsWithDecision(item.previousDecision, decision)
  )
}
