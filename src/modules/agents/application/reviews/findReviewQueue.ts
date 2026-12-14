import type { EventDraft, ItemId, ListedItem, PostDraft, ReviewedItem } from '@/platform/lib'
import { listLimit } from '@/platform/lib'

import type { Caller } from '../../domain/caller'
import type { ReviewRead, ReviewReads, RunLog } from '../../domain/ports'
import { canPublish } from '../../domain/publishOnRequest'
import type { SUGGESTION_COLLECTIONS } from '../../domain/suggestion'
import { filedByAnother } from './separation'

/** The stores of one request the queue reads, each only as far as it needs. */
export type QueueStores = { desks: ReviewReads; runLog: Pick<RunLog, 'ownerOf'> }

type Collection = (typeof SUGGESTION_COLLECTIONS)[number]

/** A draft as a reviewer reads it, whichever collection it is in. */
type Draft = PostDraft & Partial<EventDraft>

/**
 * One waiting draft as the reviewer judges it (#2043): what a neighbor would read, where it came
 * from, and the version token a review must name. Never the run or the account that filed it.
 */
export type ReviewPacket = {
  collection: Collection
  id: ItemId
  title: string
  /** The version the packet was read from: `recordReview` refuses any other. */
  version: string
  /** The card text. */
  summary: string
  bodyMarkdown: string
  categoryIds: readonly ItemId[]
  coverId: ItemId | null
  previewImageId: ItemId | null
  source: { name: string | null; url: string | null; externalId: string | null }
  /** An event's day, times and registration link; `null` for a post. */
  event: {
    day: string
    timeStart: string | null
    timeEnd: string | null
    registrationUrl: string | null
  } | null
}

/** The packet of a read item, its body already written as Markdown. */
function packetOf(
  collection: Collection,
  id: ItemId,
  { draft, provenance }: ReviewedItem<Draft>,
  version: string,
  bodyMarkdown: string,
): ReviewPacket {
  return {
    collection,
    id,
    title: draft.title,
    version,
    summary: draft.summary,
    bodyMarkdown,
    categoryIds: draft.categoryIds,
    coverId: draft.coverId,
    previewImageId: draft.previewImageId,
    source: {
      name: provenance.sourceName,
      url: provenance.sourceUrl,
      externalId: provenance.externalId,
    },
    event:
      collection === 'events' && draft.day !== undefined
        ? {
            day: draft.day,
            timeStart: draft.timeStart ?? null,
            timeEnd: draft.timeEnd ?? null,
            registrationUrl: draft.registrationUrl ?? null,
          }
        : null,
  }
}

/**
 * The packet of one listed item, or `null` when the caller can't review it now: it is gone, no
 * longer a waiting suggestion by that title, has no version token to bind a review to, was filed
 * by the caller (or who filed it can't be read), or its body has no Markdown form.
 */
async function packetFor(
  stores: QueueStores,
  caller: Caller,
  collection: Collection,
  listed: ListedItem,
): Promise<ReviewPacket | null> {
  const desk: ReviewRead<Draft> = stores.desks[collection]
  const item = await desk.read(listed.id)
  const version = item?.state.latestVersion ?? null
  if (!item || version === null || !canPublish(item.state, listed.title)) return null
  if (!(await filedByAnother(stores.runLog, caller, item.provenance.agentRunId))) return null
  try {
    return packetOf(collection, listed.id, item, version, await desk.markdownOf(item.draft.body))
  } catch {
    // A body the reviewer can't read whole is left for staff, never shown in part
    return null
  }
}

/** The two lists taken in turn, an event then a post, so neither crowds the other out. */
function inTurn(events: ListedItem[], posts: ListedItem[]) {
  const turns: { collection: Collection; listed: ListedItem }[] = []
  for (let index = 0; index < Math.max(events.length, posts.length); index++) {
    const event = events[index]
    const post = posts[index]
    if (event) turns.push({ collection: 'events', listed: event })
    if (post) turns.push({ collection: 'posts', listed: post })
  }
  return turns
}

/**
 * The waiting drafts a separate reviewer may judge, at most `limit` of them (#2043): each area's
 * suggestions waiting for review, newest filed first, as packets bound to the version read. A draft
 * the caller filed itself is left out, since its review would be refused (`recordReview`), and so is
 * anything that can't be bound or read whole. A caller the MCP address did not check reads none.
 */
export async function findReviewQueue(
  stores: QueueStores,
  caller: Caller | null,
  limit: number,
): Promise<ReviewPacket[]> {
  const most = listLimit(limit)
  if (caller === null || caller.credential === null || most === 0) return []
  const [events, posts] = await Promise.all([
    stores.desks.events.waiting(most),
    stores.desks.posts.waiting(most),
  ])
  const packets: ReviewPacket[] = []
  for (const { collection, listed } of inTurn(events, posts)) {
    if (packets.length === most) break
    const packet = await packetFor(stores, caller, collection, listed)
    if (packet) packets.push(packet)
  }
  return packets
}
