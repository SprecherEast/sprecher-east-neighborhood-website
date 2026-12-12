import type { PayloadRequest } from 'payload'

import { judgeSourceRun, type SourceRunVerdict } from '../domain/sourceRun'
import { AGENT_RUNS } from './agentRuns'
import { scopesOfRequest } from './scopes'

/**
 * Checks the run a caller names as the one an item was reviewed from (#1698): read with access
 * bypassed, since the caller may not see it, and only its owner is used; the rule then decides
 * (`domain/sourceRun.ts`) from that and the scopes the server recorded on the request.
 */
export async function checkSourceRun(
  req: PayloadRequest,
  named: string | null | undefined,
): Promise<SourceRunVerdict> {
  if (named === null || named === undefined) return 'none'
  const { docs } = await req.payload.find({
    collection: AGENT_RUNS,
    where: { runId: { equals: named } },
    select: { agent: true },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  const run = docs[0]
  const owner = run
    ? typeof run.agent === 'object'
      ? (run.agent?.id ?? -1)
      : (run.agent ?? -1)
    : null
  return judgeSourceRun({
    named,
    runOwner: owner,
    callerId: typeof req.user?.id === 'number' ? req.user.id : null,
    scopes: scopesOfRequest(req),
  })
}

/** What the tools tell the calling AI about naming the run. */
export const SOURCE_RUN_HELP =
  'Optional. The runId of the run whose report this item was reviewed from, such as a scheduled ' +
  'scout run: your own run, or any run when your client may read every agent’s runs. The site ' +
  'keeps that run while the item is published.'
