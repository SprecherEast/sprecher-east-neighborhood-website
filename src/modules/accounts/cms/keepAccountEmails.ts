import type { PayloadRequest } from 'payload'

import type { ConfirmedEmailKeeper } from '@/platform/lib/emailConfirmation'

import type { AccountFlowsFor } from './flows'

/**
 * For the verification module (#274): a confirmed address stays while an account uses it. Only
 * a person without an account has their confirmation deleted for retention. The kernel's
 * `ConfirmedEmailKeeper` for the retention task's request, whose flows it asks (`flowsFor`, bound in
 * `cms.ts`, #1902, #1903); `payload.config.ts` hands it over (decision 0008).
 */
export const keepAccountEmails =
  (flowsFor: AccountFlowsFor<'addressesWithAccounts'>) =>
  (req: PayloadRequest): ConfirmedEmailKeeper =>
  (addresses) =>
    flowsFor(req).addressesWithAccounts(addresses)
