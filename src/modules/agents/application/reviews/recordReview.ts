import type { EventDraft, ItemId, PostDraft } from '@/platform/lib'

import type { Caller } from '../../domain/caller'
import type { ReviewLog, ReviewRead, ReviewReads, RunLog } from '../../domain/ports'
import { canPublish } from '../../domain/publishOnRequest'
import { readReviewInput, readReviewJudgment } from '../../domain/review'
import { filedByAnother } from './separation'

/** The stores of one request recording a review reads and writes, each only as far as it needs. */
export type RecordStores = {
  desks: { [Collection in keyof ReviewReads]: Pick<ReviewReads[Collection], 'read'> }
  runLog: Pick<RunLog, 'ownerOf' | 'runsNamed'>
  reviews: Pick<ReviewLog, 'record'>
}

/** A review kept, pending until the publisher decides. */
export type Recorded = { status: 'recorded'; id: ItemId }

/**
 * A review refused, for the edge to word: an input with a field missing, extra or out of shape
 * (`invalid`); a judgment that isn't a complete review (`unreadable`); no waiting suggestion with
 * that id and that exact title, one answer for both (`not-found`); an item filed by the caller, or
 * whose filer can't be read (`not-separate`); or a version that is no longer the latest (`stale`).
 */
export type ReviewRefusal = {
  refused: 'invalid' | 'unreadable' | 'not-found' | 'not-separate' | 'stale'
}

const refuse = (refused: ReviewRefusal['refused']): ReviewRefusal => ({ refused })

/**
 * Records a separate reviewer's judgment of one waiting draft (#2043), with every step in this
 * order: a caller the MCP address checked; the input, strictly; the judgment, strictly (the four
 * stages); the item, a suggestion still waiting under that exact title; a filer other than the
 * caller; and the version the reviewer read, still the latest. The server names the reviewer, the
 * filing run and the time, and the new review replaces the item's pending one. Nothing is published
 * here: the site's publisher (#1976) reads the review later. A store's failure rejects as it came.
 */
export async function recordReview(
  stores: RecordStores,
  caller: Caller | null,
  input: unknown,
  at: Date,
): Promise<Recorded | ReviewRefusal> {
  if (caller === null || caller.credential === null) return refuse('not-found')
  const request = readReviewInput(input)
  if (request === null) return refuse('invalid')
  const judgment = readReviewJudgment(request.judgment)
  if (judgment === null) return refuse('unreadable')

  const desk: Pick<ReviewRead<PostDraft & Partial<EventDraft>>, 'read'> = stores.desks[
    request.collection
  ]
  const item = await desk.read(request.id)
  if (!item || !canPublish(item.state, request.title)) return refuse('not-found')
  const { agentRunId } = item.provenance
  if (!(await filedByAnother(stores.runLog, caller, agentRunId))) return refuse('not-separate')
  if (item.state.latestVersion === null || item.state.latestVersion !== request.version) {
    return refuse('stale')
  }

  const [filingRun] = agentRunId ? await stores.runLog.runsNamed({ runIds: [agentRunId] }) : []
  const id = await stores.reviews.record({
    collection: request.collection,
    item: request.id,
    title: item.state.title,
    version: request.version,
    judgment,
    reviewer: caller.id,
    filingRun: filingRun?.id ?? null,
    at: at.toISOString(),
  })
  return { status: 'recorded', id }
}
