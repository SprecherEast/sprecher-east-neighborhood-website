import type { PayloadRequest } from 'payload'
import { describe, expect, it, vi } from 'vitest'

import { ACCOUNTS, ADA, GRACE } from '../testing/contract/fixtures'
import { inMemoryAccountStore } from '../testing/inMemoryAccountStore'
import { testStoredId } from '../testing/ids'
import { newPasskey } from '../testing/passkeyFixtures'
import { recordingHookFlows } from '../testing/recordingHookFlows'
import { deletePasskeysWithAccount } from './deletePasskeysWithAccount'

const req = { payload: {} } as unknown as PayloadRequest

/** Ada and Grace with a passkey each, and the hook on the flows of its own request. */
function setUp() {
  const store = inMemoryAccountStore(ACCOUNTS)
  const [ada, grace] = [store.idOf(ADA.email), store.idOf(GRACE.email)]
  store.passkeys.add(newPasskey(ada))
  store.passkeys.add(newPasskey(grace))
  const flows = recordingHookFlows(store.housekeeping)
  const flowsFor = vi.fn(() => flows)
  const run = (id: number | string) =>
    deletePasskeysWithAccount(flowsFor)({ id, req, collection: {} as never, context: {} })
  return { store, ada, grace, flows, flowsFor, run }
}

describe('deletePasskeysWithAccount (#1313)', () => {
  it('forgets the deleted account’s passkeys before it goes, and no one else’s', async () => {
    const { store, ada, grace, flowsFor, run } = setUp()

    // Payload hands the hook the stored id; the flows get the core's id (#1908)
    await run(testStoredId(ada))

    expect(await store.passkeys.listFor(ada)).toEqual([])
    expect(await store.passkeys.listFor(grace)).toHaveLength(1)
    expect(flowsFor).toHaveBeenCalledExactlyOnceWith(req)
  })

  it('reads an id a Local API caller passes as text', async () => {
    const { store, ada, run } = setUp()
    await run(String(testStoredId(ada)))
    expect(await store.passkeys.listFor(ada)).toEqual([])
  })

  it('does not hide a failure: the account’s delete stops with it', async () => {
    const { ada, flows, run } = setUp()
    vi.spyOn(flows, 'forgetPasskeysOf').mockRejectedValue(new Error('database is locked'))
    await expect(run(testStoredId(ada))).rejects.toThrow('database is locked')
  })

  it.each(['not-an-id', '', 0, -3, 1.5])(
    'stops the delete for %j, which no account can have, forgetting nothing',
    async (id) => {
      const { flows, run } = setUp()
      const forget = vi.spyOn(flows, 'forgetPasskeysOf')
      await expect(run(id)).rejects.toThrow('The account to delete has no valid id')
      expect(forget).not.toHaveBeenCalled()
    },
  )
})
