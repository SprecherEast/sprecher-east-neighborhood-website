import type { PayloadRequest } from 'payload'
import { describe, expect, it, vi } from 'vitest'

import { recordRunChecks, type RunChecks, runChecksOf } from './flows'

/*
 * The run check an MCP request may make, recorded for it once its credential is checked (#1930):
 * a request is answered only with the check recorded for that same request object, bound to that
 * request, and a request that never passed the check has none, so the tool fails closed.
 */

const request = () => ({}) as PayloadRequest

/** A run check that refuses only the run named `label`, to tell which was recorded where. */
const checksLabelled = (label: string) =>
  vi.fn<RunChecks>(() => ({
    checkSourceRun: async (_caller, named) => (named === label ? 'refuse' : 'record'),
  }))

/** The label of the check recorded for `req`: the one run name it refuses, of the two asked. */
const labelOf = async (req: PayloadRequest) => {
  for (const name of ['this', 'first', 'second']) {
    if ((await runChecksOf(req)?.checkSourceRun(null, name)) === 'refuse') return name
  }
  return null
}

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
    expect(await labelOf(req)).toBe('this')
  })

  it('shows one request nothing of another’s, even one that looks the same', async () => {
    const first = request()
    const second = request()
    recordRunChecks(first, checksLabelled('first'))
    expect(runChecksOf(second)).toBeNull()
    recordRunChecks(second, checksLabelled('second'))
    expect(await labelOf(first)).toBe('first')
    expect(await labelOf(second)).toBe('second')
  })
})
