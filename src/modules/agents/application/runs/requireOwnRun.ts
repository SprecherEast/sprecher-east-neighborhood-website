import type { Caller } from '../../domain/caller'
import type { OwnRun, RunLog } from '../../domain/ports'

/**
 * The caller's own run with this run id (#1698, #1930), found by its owner: a caller that may read
 * every agent's runs (`runs`) still attaches what it sends only to its own. Another agent's run, a
 * run that was never stored and a request with no caller are all the same "not found".
 */
export async function requireOwnRun(
  runLog: Pick<RunLog, 'findOwnRun'>,
  caller: Caller | null,
  runId: string,
): Promise<OwnRun | 'not-found'> {
  if (caller === null) return 'not-found'
  return (await runLog.findOwnRun(runId, caller.id)) ?? 'not-found'
}
