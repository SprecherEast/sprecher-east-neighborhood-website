import type { AgentFlows, RunLog } from '../../domain/ports'
import { checkSourceRun } from './checkSourceRun'
import { mayReportOn } from './mayReportOn'
import { reportItem } from './reportItem'
import { requireOwnRun } from './requireOwnRun'

/**
 * The run log as the agent-facing flows read and write it: what their use cases call, and never
 * the upkeep's reads of every run or its delete (least privilege).
 */
export type AgentLog = Pick<RunLog, 'findOwnRun' | 'ownerOf' | 'ownsRunRecord' | 'addReport'>

/**
 * The flows AI agent access's tools and hooks ask of the core, bound to one request's run log
 * (decision 0026 §3.2, the owner's decision of 2026-12-12 on #1809; #1930). `cms.ts` binds them to
 * the adapter; the use cases' tests run them on the in-memory fake.
 */
export const agentFlows = (runLog: AgentLog): AgentFlows => ({
  requireOwnRun: (caller, runId) => requireOwnRun(runLog, caller, runId),
  reportItem: (caller, report) => reportItem(runLog, caller, report),
  checkSourceRun: (caller, named) => checkSourceRun(runLog, caller, named),
  mayReportOn: (caller, run) => mayReportOn(runLog, caller, run),
})
