import type { PayloadRequest } from 'payload'
import { describe, expect, it, vi } from 'vitest'

import { ACCOUNTS, ADA, NOBODY } from '../testing/contract/fixtures'
import { inMemoryAccountStore } from '../testing/inMemoryAccountStore'
import { recordingHookFlows } from '../testing/recordingHookFlows'
import { keepAccountEmails } from './keepAccountEmails'

const req = { payload: {} } as unknown as PayloadRequest

describe('keepAccountEmails (#274)', () => {
  it('keeps the addresses an account uses, asked of its own request’s flows', async () => {
    const flows = recordingHookFlows(inMemoryAccountStore(ACCOUNTS).housekeeping)
    const flowsFor = vi.fn(() => flows)

    const kept = await keepAccountEmails(flowsFor)([ADA.email, NOBODY], req)

    expect([...kept]).toEqual([ADA.email])
    expect(flowsFor).toHaveBeenCalledExactlyOnceWith(req)
  })

  it('keeps nothing for no addresses', async () => {
    const flows = recordingHookFlows(inMemoryAccountStore(ACCOUNTS).housekeeping)
    expect((await keepAccountEmails(() => flows)([], req)).size).toBe(0)
  })
})
