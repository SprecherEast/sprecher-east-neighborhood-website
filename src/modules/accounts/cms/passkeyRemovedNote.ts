import type { CollectionAfterDeleteHook } from 'payload'

import { toItemId } from '@/platform/payload/storedId'

import type { AccountFlowsFor } from './flows'

/**
 * An admin deleting a passkey in `/admin` sends its account's address the same short note a
 * resident's own removal does (#1316, decision 0021): the label, the time, no link. It runs after
 * the delete and hands the deleted row's account and label to the flows of its own request
 * (`flowsFor`, bound in `cms.ts`), which read the address and log a failure, so a failed note never
 * brings the passkey back (#1901). A resident's own removal and the delete of a whole account go
 * through the database adapter, which runs no hooks: the first sends the note from its use case,
 * the second sends none, since the account is going.
 */
export const passkeyRemovedNote =
  (flowsFor: AccountFlowsFor<'passkeyWasRemoved'>): CollectionAfterDeleteHook =>
  async ({ doc, req }) => {
    // The row's own account, stored as its id or populated as the account
    const account = typeof doc.account === 'object' ? doc.account?.id : doc.account
    if (typeof account !== 'number') return
    await flowsFor(req).passkeyWasRemoved({ account: toItemId(account), label: String(doc.label) })
  }
