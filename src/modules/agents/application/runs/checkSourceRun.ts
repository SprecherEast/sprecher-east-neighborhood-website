import type { Caller } from '../../domain/caller'
import type { RunLog } from '../../domain/ports'
import { judgeSourceRun, type SourceRunVerdict } from '../../domain/sourceRun'

/**
 * Checks the run a caller names as the one an item was reviewed from (#1698, #1930): its owner is
 * read past access, since the caller may not see the run, and only the owner is used; the rule then
 * decides from it and the scopes the server recorded for the caller (`judgeSourceRun`).
 */
export async function checkSourceRun(
  runLog: Pick<RunLog, 'ownerOf'>,
  caller: Caller | null,
  named: string | null | undefined,
): Promise<SourceRunVerdict> {
  if (named === null || named === undefined) return 'none'
  return judgeSourceRun({
    named,
    runOwner: await runLog.ownerOf(named),
    callerId: caller?.id ?? null,
    scopes: caller?.scopes ?? [],
  })
}
