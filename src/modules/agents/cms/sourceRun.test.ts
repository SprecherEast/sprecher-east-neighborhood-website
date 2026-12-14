import type { PayloadRequest } from 'payload'
import { describe, expect, it, vi } from 'vitest'

import { recordRunChecks } from './flows'
import { checkSourceRun } from './sourceRun'

/*
 * `checkSourceRun`, the bridge `publishItem` and `createSuggestion` call with only their request
 * (#1930): naming no run needs no check; a named run is judged by the run checks recorded for that
 * request, and refused on a request that did not pass the MCP check. Through real MCP requests:
 * `cms/sourceRun.payload.test.ts`.
 */

const agentRequest = () => ({ user: { id: 7, role: 'agent' } }) as unknown as PayloadRequest

describe('checkSourceRun', () => {
  it('refuses a named run on a request with no run checks recorded', async () => {
    expect(await checkSourceRun(agentRequest(), 'x')).toBe('refuse')
  })

  it.each([null, undefined])(
    'has nothing to check when %s is named, without a read',
    async (named) => {
      const req = agentRequest()
      const check = vi.fn(async () => 'record' as const)
      recordRunChecks(req, () => ({
        requireOwnRun: async () => 'not-found',
        checkSourceRun: check,
      }))
      expect(await checkSourceRun(req, named)).toBe('none')
      expect(await checkSourceRun(agentRequest(), named)).toBe('none')
      expect(check).not.toHaveBeenCalled()
    },
  )

  it('asks the recorded checks, as the agent signed in on the request', async () => {
    const req = agentRequest()
    const check = vi.fn(async () => 'record' as const)
    recordRunChecks(req, () => ({ requireOwnRun: async () => 'not-found', checkSourceRun: check }))
    expect(await checkSourceRun(req, 'scout-1')).toBe('record')
    expect(check).toHaveBeenCalledWith({ id: '7', scopes: [], credential: null }, 'scout-1')
  })
})
