import { describe, expect, it } from 'vitest'

import type { AccountStoreHarness } from '../accountStoreContract'
import { NEVER_GIVEN_ACCOUNT } from '../passkeyFixtures'
import { ACCOUNTS, ADA, GRACE, UNCONFIRMED } from './fixtures'

/**
 * The contract's cases on an account's own address (#1901), where the CMS hooks' notes go: the
 * address of the account named, never another's, and nothing for an account the store never gave.
 */
export function describeAccountAddress(harness: () => AccountStoreHarness) {
  describe('an account’s own address', () => {
    it('answers the address of the account named, whichever it is', async () => {
      const { store, idOf } = await harness().seed(ACCOUNTS)

      expect(await store.emailOf(idOf(ADA.email))).toBe(ADA.email)
      expect(await store.emailOf(idOf(GRACE.email))).toBe(GRACE.email)
      expect(await store.emailOf(idOf(UNCONFIRMED.email))).toBe(UNCONFIRMED.email)
    })

    it('answers nothing for an account the store never gave', async () => {
      const { store } = await harness().seed(ACCOUNTS)

      expect(await store.emailOf(NEVER_GIVEN_ACCOUNT)).toBeNull()
    })
  })
}
