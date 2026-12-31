import type { PayloadRequest, TaskConfig, TaskHandler } from 'payload'
import { vi } from 'vitest'

import type { AccountCmsFlows } from '../domain/ports'
import type { RecordingHookFlows } from './recordingHookFlows'

/*
 * For the retention tasks' tests (#1902): runs a task, built on the flows given, on a request of
 * its own whose logger records what is logged.
 */

/** A retention task as `cms.ts` builds it from the flows of each request. */
type RetentionTask = (flowsFor: (req: PayloadRequest) => AccountCmsFlows) => TaskConfig<{
  input: object
  output: { deleted: number }
}>

export async function runRetentionTask(task: RetentionTask, flows: RecordingHookFlows) {
  const info = vi.fn()
  const req = { payload: { logger: { info } } } as unknown as PayloadRequest
  const flowsFor = vi.fn(() => flows)
  const handler = task(flowsFor).handler as TaskHandler<never>
  const result = handler({ req } as never)
  return { result, info, req, flowsFor }
}
