import type { EventDraft, PostChanges, PostDraft, ReviewDesk } from '@/platform/lib'

import { type Caller, isOwnersConnection } from '../../domain/caller'
import type {
  OwnersWordRefusal,
  Published,
  PublishRequest,
  PublishStores,
} from '../../domain/ownersWordPorts'
import {
  markerLinesIn,
  misplacedLine,
  misplacedLinesIn,
  PICTURE_LINES_LEFT,
} from '../../domain/pictures'
import { canPublish, onRequestDecision } from '../../domain/publishOnRequest'
import { canPublishRevision, revisionPublishedDecision } from '../../domain/revision'
import { checkSourceRun } from '../runs/checkSourceRun'

/** A review desk as publishing reaches it, whichever collection is named. */
type PublishDesk = Pick<
  ReviewDesk<PostDraft & Partial<EventDraft>, PostChanges>,
  'read' | 'publish'
>

/**
 * Publishes the item the owner named (#1659, #1934), with every step in this order: the owner's
 * connection, before anything is read (`isOwnersConnection`); the item, a suggestion waiting in the
 * review queue with nothing of it live (`canPublish`) or a live item's revision `draftRevision`
 * drafted (`canPublishRevision`, #1488), named by its exact title; a `[picture: name]` line left
 * in its text, which would go live as words (#1848); the run it was reviewed from, when one is
 * named (#1698); then the one publish, with the decision line naming the caller. A suggestion is
 * approved and may record its source run; a revision keeps the item's review status and where it
 * came from. Each refusal changes nothing and comes back as a value for the edge to word; a store's
 * failure rejects as it came.
 */
export async function publishItem(
  { desks, runLog }: PublishStores,
  caller: Caller | null,
  { collection, id, title, sourceRunId }: PublishRequest,
  now: Date,
): Promise<Published | OwnersWordRefusal> {
  if (caller === null || !isOwnersConnection(caller)) return { refused: 'not-allowed' }
  const desk: PublishDesk = desks[collection]
  const item = await desk.read(id)
  const revision = item !== null && canPublishRevision(item.state, title)
  if (!item || (!revision && !canPublish(item.state, title))) return { refused: 'not-publishable' }

  // A picture line, wherever it sits, would go live as text (#1488, #1848)
  const [misplaced] = misplacedLinesIn(item.draft.body)
  if (misplaced) {
    return { refused: 'picture-line', problem: misplacedLine(misplaced, 'published', revision) }
  }
  if (markerLinesIn(item.draft.body).length > 0) {
    return { refused: 'picture-line', problem: PICTURE_LINES_LEFT }
  }

  // A run the caller may not name refuses the publish with the same answer; the item stays held
  const cited = await checkSourceRun(runLog, caller, sourceRunId)
  if (cited === 'refuse') return { refused: 'not-publishable' }

  const answer = await desk.publish(id, {
    decision: revision
      ? revisionPublishedDecision(caller.id, now)
      : onRequestDecision(caller.id, now),
    // A revision keeps the item's review status: staff content stays staff content
    approve: !revision,
    // A revision keeps where the item came from
    ...(cited === 'record' && !revision ? { sourceRunId } : {}),
  })
  // A save the store refuses (or a publish it finds stale, though this one names no version)
  if (answer.status !== 'saved') return { refused: 'not-saved' }
  return { status: 'published', collection, id, slug: answer.slug ?? item.slug }
}
