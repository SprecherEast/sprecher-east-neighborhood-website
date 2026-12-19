import type { PayloadRequest } from 'payload'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { testAccountId } from '../testing/ids'
import { recordingHookFlows, type RecordingHookFlows } from '../testing/recordingHookFlows'
import { passkeyRemovedNote } from './passkeyRemovedNote'

// The hook on an admin's delete (#1316, #1901): it hands the deleted row's account and label to
// the flows of its own request, and the flows send the note (`application/accountHookFlows.ts`).

const req = { payload: {} } as unknown as PayloadRequest
const ADA = testAccountId(7)
let flows: RecordingHookFlows
let flowsFor: ReturnType<typeof vi.fn<(req: PayloadRequest) => RecordingHookFlows>>

const run = (doc: Record<string, unknown>) =>
  passkeyRemovedNote(flowsFor)({ doc, id: 12, req, collection: {} as never, context: {} })

beforeEach(() => {
  flows = recordingHookFlows()
  flowsFor = vi.fn(() => flows)
})

describe('passkeyRemovedNote (#1316)', () => {
  it('tells the flows of its own request which account’s passkey went, and its label', async () => {
    await run({ id: 12, account: ADA, label: 'My phone' })
    expect(flowsFor).toHaveBeenCalledExactlyOnceWith(req)
    expect(flows.removed).toEqual([{ account: ADA, label: 'My phone' }])
  })

  it('reads the account from a populated relationship too', async () => {
    await run({ id: 12, account: { id: ADA }, label: 'Key' })
    expect(flows.removed).toEqual([{ account: ADA, label: 'Key' }])
  })

  it.each([
    ['no account on the row', { id: 12, label: 'x' }],
    ['an empty relationship', { id: 12, account: null, label: 'x' }],
  ])('tells the flows nothing for %s', async (_name, doc) => {
    await run(doc)
    expect(flows.removed).toEqual([])
  })
})
