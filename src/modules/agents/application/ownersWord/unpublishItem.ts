import type { EventDraft, PostChanges, PostDraft, ReviewDesk } from '@/platform/lib'

import { type Caller, isOwnersConnection } from '../../domain/caller'
import type {
  NamedItem,
  OwnersWordRefusal,
  TakenBack,
  TakeBackStores,
} from '../../domain/ownersWordPorts'
import { canTakeBack, takenBackDecision } from '../../domain/publishOnRequest'

/** A review desk as a take-back reaches it, whichever collection is named. */
type TakeBackDesk = Pick<
  ReviewDesk<PostDraft & Partial<EventDraft>, PostChanges>,
  'read' | 'takeBack'
>

/**
 * Takes back to the review queue the item the owner named (#1659, #1934): the owner's connection,
 * before anything is read; then only what `publishItem` published, live, with nobody's save since
 * and a version history that shows it (`canTakeBack`); then the one take-back, with the decision
 * line naming the caller. A revision that went live is never taken back. Answers whether the steps
 * after saving ran; each refusal changes nothing and comes back as a value.
 */
export async function unpublishItem(
  { desks }: TakeBackStores,
  caller: Caller | null,
  { collection, id, title }: NamedItem,
  now: Date,
): Promise<TakenBack | OwnersWordRefusal> {
  if (caller === null || !isOwnersConnection(caller)) return { refused: 'not-allowed' }
  const desk: TakeBackDesk = desks[collection]
  const item = await desk.read(id)
  if (!item || !canTakeBack(item.state, title)) return { refused: 'not-taken-back' }
  const answer = await desk.takeBack(id, { decision: takenBackDecision(caller.id, now) })
  if (answer.status !== 'saved') return { refused: 'not-saved' }
  return { status: 'unpublished', collection, id, refreshed: answer.refreshed }
}
