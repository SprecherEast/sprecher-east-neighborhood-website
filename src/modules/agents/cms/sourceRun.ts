import type { PayloadRequest } from 'payload'

import type { SourceRunVerdict } from '../domain/sourceRun'
import { runChecksOf } from './flows'
import { callerOfRequest } from './scopes'

/**
 * Checks the run a caller names as the one an item was reviewed from (`checkSourceRun` in
 * `application/runs/`, #1698, #1930), as the caller the server checked. For `publishItem`, until it
 * takes its flows as an argument (#1934); `submitSuggestion` calls the use case itself (#1933). A
 * run named on a request that did not pass the MCP check is refused.
 */
export async function checkSourceRun(
  req: PayloadRequest,
  named: string | null | undefined,
): Promise<SourceRunVerdict> {
  if (named === null || named === undefined) return 'none'
  const checks = runChecksOf(req)
  return checks ? checks.checkSourceRun(callerOfRequest(req), named) : 'refuse'
}

/** What the tools tell the calling AI about naming the run. */
export const SOURCE_RUN_HELP =
  'Optional. The runId of the run whose report this item was reviewed from, such as a scheduled ' +
  'scout run: your own run, or any run when your client may read every agent’s runs. The site ' +
  'keeps that run while the item is published.'
