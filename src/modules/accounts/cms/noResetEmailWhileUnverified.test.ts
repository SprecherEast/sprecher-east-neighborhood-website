import type { PayloadRequest } from 'payload'
import { describe, expect, it, vi } from 'vitest'

import { ACCOUNTS } from '../testing/contract/fixtures'
import { inMemoryAccountStore } from '../testing/inMemoryAccountStore'
import { recordingHookFlows } from '../testing/recordingHookFlows'
import { noResetEmailWhileUnverified } from './noResetEmailWhileUnverified'

// The rule of #187 in the hook, the lookup in the flows of its own request (#1902): on the
// contract's accounts, `unconfirmed@example.com` never confirmed its address.

const req = { payload: {} } as unknown as PayloadRequest

/** Runs the hook for an operation on the contract's accounts. */
async function run(operation: string, data: unknown) {
  const flows = recordingHookFlows(inMemoryAccountStore(ACCOUNTS).housekeeping)
  const asked = vi.spyOn(flows, 'isAwaitingConfirmation')
  const flowsFor = vi.fn(() => flows)
  const args = { data, req }
  const result = await noResetEmailWhileUnverified(flowsFor)({
    args,
    operation,
    req,
  } as unknown as Parameters<ReturnType<typeof noResetEmailWhileUnverified>>[0])
  return { args, result, asked, flowsFor }
}

describe('noResetEmailWhileUnverified', () => {
  it('turns the reset email off for an account whose email isn’t verified', async () => {
    const { args, result, asked, flowsFor } = await run('forgotPassword', {
      email: ' Unconfirmed@Example.com ',
    })
    expect(result).toEqual({ ...args, disableEmail: true })
    // As given: the store looks it up trimmed and lowercase, as Payload does
    expect(asked).toHaveBeenCalledExactlyOnceWith(' Unconfirmed@Example.com ')
    expect(flowsFor).toHaveBeenCalledExactlyOnceWith(req)
  })

  it.each([
    ['a verified account', 'ada@example.com'],
    ['no account', 'nobody@example.com'],
  ])('leaves the email on for %s', async (_, email) => {
    const { args, result } = await run('forgotPassword', { email })
    expect(result).toBe(args)
  })

  it('does nothing for other operations or a request without an email', async () => {
    for (const [operation, data] of [
      ['login', { email: 'unconfirmed@example.com' }],
      ['create', { email: 'unconfirmed@example.com' }],
      ['forgotPassword', {}],
      ['forgotPassword', { email: '  ' }],
    ] as const) {
      const { args, result, asked } = await run(operation, data)
      expect(result).toBe(args)
      expect(asked).not.toHaveBeenCalled()
    }
  })
})
