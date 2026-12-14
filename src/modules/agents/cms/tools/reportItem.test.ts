import type { PayloadRequest } from 'payload'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'

import type { AgentFlows } from '../../domain/ports'
import pinned from '../../testing/runLogTools.json'
import { type AgentFlowsFor, flowsOf } from '../flows'
import { callerOfRequest } from '../scopes'
import type * as scopes from '../scopes'
import { reportItemTool } from './reportItem'

/*
 * `reportItem` as a thin edge (#1930): it parses the arguments, hands the caller the server checked
 * and the report to the `reportItem` flow, and answers the same line of JSON as before, with the
 * id as a number; a run that is not the caller's is the same "not found". The whole call through
 * the real MCP handler and the Payload run log is `src/payload.config.agentTools.test.ts`, and the
 * use case on the fake is `application/runs/ownRun.test.ts`. Also here: the tool an AI sees keeps
 * its name, description and input, pinned from before the move (`testing/runLogTools.json`).
 */

vi.mock('../scopes', async (importOriginal) => ({
  ...(await importOriginal<typeof scopes>()),
  callerOfRequest: vi.fn(),
}))

const CALLER = { id: '10', scopes: ['suggest' as const], credential: 'key' as const }
const req = { t: (key: string) => key } as unknown as PayloadRequest
const ARGS = {
  runId: 'scout-1',
  kind: 'needs-review',
  summary: 'Check the date.',
  evidence: [],
  flags: [],
  sourceUrl: 'https://e.com/a',
}

let flows: { [Name in keyof AgentFlows]: ReturnType<typeof vi.fn> }
const flowsFor = (() => flows) as unknown as AgentFlowsFor
const tool = () => reportItemTool(flowsOf(flowsFor, ['reportItem']))

beforeEach(() => {
  vi.mocked(callerOfRequest).mockReturnValue(CALLER)
  flows = {
    requireOwnRun: vi.fn(),
    reportItem: vi.fn(async () => ({ status: 'reported', runId: 'scout-1', id: '42' })),
    checkSourceRun: vi.fn(),
    mayReportOn: vi.fn(),
  }
})

describe('reportItem', () => {
  it('reports through the flow as the caller the server checked, and answers the id', async () => {
    const answer = await tool().handler({ ...ARGS, targetCollection: 'posts', targetId: 7 }, req)
    expect(answer.content[0]?.text).toBe('{"status":"reported","runId":"scout-1","id":42}')
    expect(flows.reportItem).toHaveBeenCalledWith(CALLER, {
      ...ARGS,
      targetCollection: 'posts',
      targetId: '7',
    })
  })

  it('passes a missing or empty target on as it came', async () => {
    await tool().handler({ ...ARGS, targetId: null }, req)
    await tool().handler(ARGS, req)
    expect(flows.reportItem).toHaveBeenNthCalledWith(1, CALLER, { ...ARGS, targetId: null })
    expect(flows.reportItem).toHaveBeenNthCalledWith(2, CALLER, ARGS)
  })

  it('answers not found when the run is not the caller’s', async () => {
    flows.reportItem.mockResolvedValue('not-found')
    await expect(tool().handler(ARGS, req)).rejects.toMatchObject({ status: 404 })
  })

  it('refuses malformed arguments before anything is reported', async () => {
    await expect(tool().handler({ ...ARGS, kind: 'cancel' }, req)).rejects.toThrow()
    await expect(tool().handler({ ...ARGS, extra: true }, req)).rejects.toThrow()
    expect(flows.reportItem).not.toHaveBeenCalled()
  })

  it('is given the reportItem flow and nothing else', async () => {
    await tool().handler(ARGS, req)
    for (const name of ['requireOwnRun', 'checkSourceRun', 'mayReportOn'] as const) {
      expect(flows[name]).not.toHaveBeenCalled()
    }
    expect(Object.keys(flowsOf(flowsFor, ['reportItem'])(req))).toEqual(['reportItem'])
  })
})

describe('the tool an AI sees', () => {
  it('keeps its name, description and input, byte for byte', () => {
    const { name, description, parameters } = reportItemTool(flowsOf(flowsFor, ['reportItem']))
    const seen = [{ name, description, input: z.toJSONSchema(z.object(parameters)) }]
    expect(JSON.stringify(seen)).toBe(JSON.stringify(pinned))
  })
})
