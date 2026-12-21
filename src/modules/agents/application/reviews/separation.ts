import type { ItemId } from '@/platform/lib'

import type { Caller } from '../../domain/caller'
import type { RunLog } from '../../domain/ports'

/**
 * Whether a review by `caller` is a separate one (#2043): the run that filed the item is stored and
 * owned by another agent account. A run that is gone, has no owner or is the caller's own fails
 * closed, since nothing then shows that someone other than the filer judged the item.
 */
export async function filedByAnother(
  runLog: Pick<RunLog, 'ownerOf'>,
  caller: Pick<Caller, 'id'>,
  agentRunId: string | null,
): Promise<boolean> {
  if (agentRunId === null) return false
  const owner: ItemId | null | undefined = await runLog.ownerOf(agentRunId)
  return typeof owner === 'string' && owner !== caller.id
}
