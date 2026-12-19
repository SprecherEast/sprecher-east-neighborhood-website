import type { CollectionAfterOperationHook } from 'payload'

import { toItemId } from '@/platform/payload/storedId'

import type { AccountFlowsFor } from './flows'

/**
 * After a password reset, the account's own address gets a note listing what can still log in
 * (#1353, decision 0020). It runs from Payload's own hook, after the new password is saved, so the
 * site's reset page, the REST route and `/admin` all send it. The account is the one Payload
 * reset, from its result, never the request's input; the flows of the hook's own request
 * (`flowsFor`, bound in `cms.ts`) read and send the note and log a failure, so it never undoes the
 * reset (#1901). It always hands Payload's result back unchanged.
 */
export const passwordResetNote =
  (flowsFor: AccountFlowsFor<'passwordWasReset'>): CollectionAfterOperationHook =>
  async ({ operation, req, result }) => {
    if (operation !== 'resetPassword') return result
    const account = (result as { user?: { id?: unknown } } | undefined)?.user?.id
    if (typeof account === 'number') await flowsFor(req).passwordWasReset(toItemId(account))
    return result
  }
