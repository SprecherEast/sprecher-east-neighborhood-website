import type { PayloadRequest } from 'payload'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { testAccountId, testStoredId } from '../testing/ids'
import { recordingHookFlows, type RecordingHookFlows } from '../testing/recordingHookFlows'
import { passwordResetNote } from './passwordResetNote'

// The hook after a password reset (#1353, #1901): Payload's own hook, so a reset from the site's
// page or from `/admin` both run it. It tells the flows of its own request which account Payload
// reset, and the flows send the note (`application/accountHookFlows.ts`).

const req = { payload: {} } as unknown as PayloadRequest
const ADA = testAccountId(7)
// Payload's result names the account by its stored id, which the hook gives as the core's
const result = { token: 't', user: { id: testStoredId(ADA), email: 'ada@example.com' } }
let flows: RecordingHookFlows
let flowsFor: ReturnType<typeof vi.fn<(req: PayloadRequest) => RecordingHookFlows>>

const run = (operation: string, out: unknown = result) =>
  passwordResetNote(flowsFor)({
    args: {} as never,
    collection: {} as never,
    operation: operation as never,
    req,
    result: out as never,
  })

beforeEach(() => {
  flows = recordingHookFlows()
  flowsFor = vi.fn(() => flows)
})

describe('passwordResetNote (#1353)', () => {
  it('tells the flows of its own request the account Payload reset, and hands back its result unchanged', async () => {
    expect(await run('resetPassword')).toBe(result)
    expect(flowsFor).toHaveBeenCalledExactlyOnceWith(req)
    expect(flows.resets).toEqual([ADA])
  })

  it.each(['login', 'forgotPassword', 'update', 'create'])(
    'does nothing after %s',
    async (operation) => {
      expect(await run(operation)).toBe(result)
      expect(flowsFor).not.toHaveBeenCalled()
    },
  )

  it('tells the flows nothing when the result names no account', async () => {
    const out = { token: 't' }
    expect(await run('resetPassword', out)).toBe(out)
    expect(flows.resets).toEqual([])
  })
})
