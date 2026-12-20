import { describeAccountNamesContract } from '@/platform/lib/testing/accountNamesContract'

import { inMemoryAuthorNames } from './inMemoryAuthorNames'

/**
 * The in-memory fake of the authors' names against the account names' contract, which Accounts's
 * read passes too: the seed's accounts get the ids `1`, `2` and so on, and the deleted one is the
 * next id, which the fake never held.
 */
describeAccountNamesContract('News’s in-memory fake', async (seed) => {
  const accounts = seed.map((name, index) => ({ id: String(index + 1), name }))
  return {
    names: inMemoryAuthorNames(accounts),
    ids: accounts.map(({ id }) => id),
    gone: String(seed.length + 1),
  }
})
