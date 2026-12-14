import { NotFound, type PayloadRequest } from 'payload'

import { toItemId } from '@/platform/payload/storedId'

import type { FlowReach } from '../flows'
import { callerOfRequest } from '../scopes'
import { answerId, toToolAnswer } from './runs'
import { reportItemInput, reportItemShape, type ReportItemInput } from './schemas'

/**
 * Adds an item for an editor to the agent's own run (`reportItem` in `application/runs/`, #1930):
 * something to review, an update or a cancellation to existing content, or a source item it
 * rejected. Each item is its own document, so two reports at once both land. The content it points
 * at is never changed. A run that is not the caller's is "not found".
 */
export async function reportItem(
  req: PayloadRequest,
  { targetId, ...input }: ReportItemInput,
  reach: FlowReach<'reportItem'>,
) {
  const reported = await reach(req).reportItem(callerOfRequest(req), {
    ...input,
    // The item reported on, in the core's words; a missing or empty one passes on as it came
    ...(targetId === undefined ? {} : { targetId: targetId === null ? null : toItemId(targetId) }),
  })
  if (reported === 'not-found') throw new NotFound(req.t)
  return { status: reported.status, runId: reported.runId, id: answerId(reported.id) }
}

/** The tool, given only the run log's `reportItem` flow. */
export const reportItemTool = (reach: FlowReach<'reportItem'>) => ({
  name: 'reportItem',
  description:
    'Report something for an editor on your current run: needs-review, update, cancel or ' +
    'rejected-invalid, with a summary, evidence and the source link. It never changes the ' +
    'content it points at.',
  parameters: reportItemShape,
  handler: async (args: Record<string, unknown>, req: PayloadRequest) =>
    toToolAnswer(await reportItem(req, reportItemInput.parse(args), reach)),
})
