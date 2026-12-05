import type { RequestContext } from 'payload'

/**
 * The one way a non-staff create of an event or post can be published (#1502): the publish rule's
 * tool issues a ticket for one item and passes it in the create's `context`; `holdSuggestions`
 * accepts it only when it is a ticket issued here, for that collection and that source id. A
 * ticket is an object held in a module-private set, so nothing a caller sends (a tool argument,
 * a REST body, item text) can make one: JSON has no way to name an object in this set. Each
 * ticket also carries the decision, so a draft records why it was held, and the run the item came
 * from, so the run behind a published item is kept (#1698).
 */

export type PublishTicket = Readonly<{
  collection: string
  externalId: string
  publish: boolean
  decision: string
  /** The AI agent run the item came from, recorded on it so its trail outlives retention (#1698). */
  agentRunId?: string | null
  /** The run the caller says the item was reviewed from, already checked by the server (#1698). */
  sourceRunId?: string | null
}>

const issued = new WeakSet<object>()
const CONTEXT_KEY = 'publishTicket'

/** A ticket for one item; `publish` false still records the decision on the draft. */
export function issuePublishTicket(ticket: PublishTicket): RequestContext {
  const frozen = Object.freeze({ ...ticket })
  issued.add(frozen)
  return { [CONTEXT_KEY]: frozen }
}

/** Withdraws a ticket once its create has finished, so it can never be used again. */
export function spendPublishTicket(context: RequestContext): void {
  const ticket = context[CONTEXT_KEY]
  if (typeof ticket === 'object' && ticket !== null) issued.delete(ticket)
}

/**
 * The ticket in `context` when it was issued here for this item, or null. A value that merely
 * looks like a ticket is not one.
 */
export function readPublishTicket(
  context: RequestContext | undefined,
  collection: string,
  data: { externalId?: unknown },
): PublishTicket | null {
  const ticket = context?.[CONTEXT_KEY]
  if (typeof ticket !== 'object' || ticket === null || !issued.has(ticket)) return null
  const { collection: forCollection, externalId } = ticket as PublishTicket
  return forCollection === collection && externalId === data.externalId
    ? (ticket as PublishTicket)
    : null
}
