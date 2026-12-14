import type { PayloadRequest } from 'payload'
import { describe, expect, it, vi } from 'vitest'

import { recordRunChecks, type RunChecks, runChecksOf } from './flows'

/*
 * The run checks an MCP request may make, recorded for it once its credential is checked (#1930):
 * a request is answered only with the checks recorded for that same request object, bound to that
 * request, and a request that never passed the check has none, so the tools fail closed.
 */

const request = () => ({}) as PayloadRequest

/** Run checks whose own-run answer carries `label`, to tell which were recorded where. */
const checksLabelled = (label: string) =>
  vi.fn<RunChecks>(() => ({
    requireOwnRun: async () => ({ id: '1', runId: label }),
    checkSourceRun: async () => 'record',
  }))

const ownRunOf = (req: PayloadRequest) => runChecksOf(req)?.requireOwnRun(null, 'any')

describe('runChecksOf', () => {
  it('has nothing for a request that was never recorded', () => {
    expect(runChecksOf(request())).toBeNull()
  })

  it('answers a recorded request with the checks bound to that request', async () => {
    const req = request()
    const checks = checksLabelled('this')
    recordRunChecks(req, checks)
    expect(checks).toHaveBeenCalledOnce()
    expect(checks).toHaveBeenCalledWith(req)
    expect(await ownRunOf(req)).toEqual({ id: '1', runId: 'this' })
  })

  it('shows one request nothing of another’s, even one that looks the same', async () => {
    const first = request()
    const second = request()
    recordRunChecks(first, checksLabelled('first'))
    expect(runChecksOf(second)).toBeNull()
    recordRunChecks(second, checksLabelled('second'))
    expect(await ownRunOf(first)).toMatchObject({ runId: 'first' })
    expect(await ownRunOf(second)).toMatchObject({ runId: 'second' })
  })
})
