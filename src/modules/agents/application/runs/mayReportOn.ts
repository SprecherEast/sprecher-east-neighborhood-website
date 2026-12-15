import type { ItemId } from '@/platform/lib'

import type { Caller } from '../../domain/caller'
import type { RunLog } from '../../domain/ports'

/**
 * Whether the caller may add a report under the run stored as `run` (#1698, #1930): only when it
 * owns that run, read past access and by owner, so reading every agent's runs (`runs`) never lets
 * it report on another's. The review-item hook asks this before any report is stored.
 */
export const mayReportOn = (
  runLog: Pick<RunLog, 'ownsRunRecord'>,
  caller: Caller,
  run: ItemId,
): Promise<boolean> => runLog.ownsRunRecord(run, caller.id)
