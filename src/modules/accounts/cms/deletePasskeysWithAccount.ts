import type { CollectionBeforeDeleteHook } from 'payload'

import { isStoredId, toItemId } from '@/platform/payload/storedId'

import type { AccountFlowsFor } from './flows'

/**
 * Deleting an account deletes its passkeys and any open challenge of its own (#1313, decision
 * 0021), so a resident's own delete (#310) and an admin's both leave nothing behind. It runs
 * before the delete, while the rows can still be found by the account, through the flows of its
 * own request (`flowsFor`, bound in `cms.ts`, #1902), so the rows go in the delete's transaction.
 * The store deletes them on the database adapter, which runs no hooks: that skips the note an
 * admin's delete of one passkey sends (`passkeyRemovedNote`), right, since the account is going. A
 * failure stops the account's delete with it, and so does an id no account can have.
 */
export const deletePasskeysWithAccount =
  (flowsFor: AccountFlowsFor<'forgetPasskeysOf'>): CollectionBeforeDeleteHook =>
  async ({ id, req }) => {
    // The id Payload deletes: its REST and GraphQL hand it over as a number already, and a Local
    // API caller may pass it as text
    const account = Number(id)
    if (!isStoredId(account)) throw new Error('The account to delete has no valid id')
    await flowsFor(req).forgetPasskeysOf(toItemId(account))
  }
