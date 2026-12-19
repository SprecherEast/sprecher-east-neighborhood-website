import type { PayloadRequest } from 'payload'
import { describe, expect, it, vi } from 'vitest'

import { SIGN_UP_CONTEXT } from '@/platform/payload/hookContextKeys'
import { ADA } from '../testing/contract/fixtures'
import { inMemoryAccountStore } from '../testing/inMemoryAccountStore'
import { recordingHookFlows } from '../testing/recordingHookFlows'
import { firstAccountIsAdmin } from './firstAccountIsAdmin'

// The rule of #354 in the hook, the count in the flows of its own request (#1902): the first
// account made on an empty store is an admin, except from sign-up, and every later one keeps its
// role. Payload's own first registration is in `src/payload.config.roles.test.ts`.

const req = { payload: {} } as unknown as PayloadRequest
const data = { email: 'new@example.com', role: 'guest' }

/** Runs the hook on a store holding `accounts`, with the given operation and context. */
async function run(
  accounts: (typeof ADA)[],
  {
    operation = 'create',
    context = {},
  }: { operation?: string; context?: Record<string, unknown> } = {},
) {
  const flows = recordingHookFlows(inMemoryAccountStore(accounts).housekeeping)
  const isFirstAccount = vi.spyOn(flows, 'isFirstAccount')
  const flowsFor = vi.fn(() => flows)
  const result = await firstAccountIsAdmin(flowsFor)({
    collection: {} as never,
    context,
    data,
    operation: operation as 'create',
    req,
  })
  return { result, flowsFor, isFirstAccount }
}

describe('firstAccountIsAdmin (#354)', () => {
  it('makes the first account on an empty store an admin, asking its own request’s flows', async () => {
    const { result, flowsFor } = await run([])
    expect(result).toEqual({ ...data, role: 'admin' })
    expect(flowsFor).toHaveBeenCalledExactlyOnceWith(req)
  })

  it('leaves every later account the role it was given', async () => {
    const { result } = await run([ADA])
    expect(result).toBe(data)
  })

  it('never promotes from the public sign-up, and asks nothing', async () => {
    const { result, isFirstAccount } = await run([], { context: { [SIGN_UP_CONTEXT]: true } })
    expect(result).toBe(data)
    expect(isFirstAccount).not.toHaveBeenCalled()
  })

  it('does nothing on an update', async () => {
    const { result, isFirstAccount } = await run([], { operation: 'update' })
    expect(result).toBe(data)
    expect(isFirstAccount).not.toHaveBeenCalled()
  })
})
