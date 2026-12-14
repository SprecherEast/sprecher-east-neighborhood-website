import { NotFound, type PayloadRequest } from 'payload'
import { describe, expect, it, vi } from 'vitest'

import { recordRunChecks } from '../flows'
import { findOwnRun } from './runs'

/*
 * `findOwnRun`, the bridge `submitSuggestion` calls with only its request (#1930): it asks the run
 * checks recorded for that request, as the agent signed in on it, and a request that did not pass
 * the MCP check finds no run at all. Through real MCP requests: `cms/runReports.payload.test.ts`.
 */

const agentRequest = () => ({ user: { id: 7, role: 'agent' } }) as unknown as PayloadRequest

describe('findOwnRun', () => {
  it('finds nothing on a request with no run checks recorded', async () => {
    await expect(findOwnRun(agentRequest(), 'scout-1')).rejects.toBeInstanceOf(NotFound)
  })

  it('asks the recorded checks, as the agent signed in on the request', async () => {
    const req = agentRequest()
    const requireOwnRun = vi.fn(async () => ({ id: '1', runId: 'scout-1' }))
    recordRunChecks(req, () => ({ requireOwnRun, checkSourceRun: async () => 'none' }))
    expect(await findOwnRun(req, 'scout-1')).toEqual({ id: '1', runId: 'scout-1' })
    expect(requireOwnRun).toHaveBeenCalledWith({ id: '7', scopes: [], credential: null }, 'scout-1')
  })

  it('answers not found when the checks find no own run', async () => {
    const req = agentRequest()
    recordRunChecks(req, () => ({
      requireOwnRun: async () => 'not-found',
      checkSourceRun: async () => 'none',
    }))
    await expect(findOwnRun(req, 'other-1')).rejects.toBeInstanceOf(NotFound)
  })
})
