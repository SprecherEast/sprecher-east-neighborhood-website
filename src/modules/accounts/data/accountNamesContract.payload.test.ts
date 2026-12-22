import { vi } from 'vitest'

import { describeAccountNamesContract } from '@/platform/lib/testing/accountNamesContract'
import { toItemId } from '@/platform/payload/storedId'
import { bootPayload, createAccount, requestAs } from '@/platform/payload/testing/inMemoryPayload'

/*
 * The account reference's names read against the account names' contract, which News's fake passes
 * too (#1880): through the adapter's `namesFor`, which `cms.ts` exports to the composition root,
 * for a request with no one signed in, on the users collection in in-memory SQLite. The read's own
 * cases (one read per account, the name selected alone, inside the request, a failed read) are in
 * `accountNames.payload.test.ts`.
 */

vi.mock('server-only', () => ({}))

describeAccountNamesContract('Accounts’s read on Payload', async (seed) => {
  const { payload } = await bootPayload()
  const { accountsAdapter } = await import('./adapter')
  const ids = []
  for (const [index, name] of seed.entries()) {
    const account = await createAccount(payload, 'editor', name ?? `unnamed-${index}`)
    if (name === null) {
      await payload.update({
        collection: 'users',
        id: account.id,
        data: { name: null },
        overrideAccess: true,
      })
    }
    ids.push(toItemId(account.id))
  }
  const gone = await createAccount(payload, 'editor', 'gone')
  await payload.delete({ collection: 'users', id: gone.id, overrideAccess: true })

  return { names: accountsAdapter.namesFor(await requestAs(payload)), ids, gone: toItemId(gone.id) }
})
