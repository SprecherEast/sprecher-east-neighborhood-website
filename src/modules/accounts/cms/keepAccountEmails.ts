import type { ConfirmedEmailKeeper } from '@/platform/payload/emailConfirmer'

import type { AccountFlowsFor } from './flows'

/**
 * For the verification module (#274): a confirmed address stays while an account uses it. Only
 * a person without an account has their confirmation deleted for retention. Asks the flows of the
 * task's own request (`flowsFor`, bound in `cms.ts`, #1902); `payload.config.ts` hands it over
 * (decision 0008).
 */
export const keepAccountEmails =
  (flowsFor: AccountFlowsFor<'addressesWithAccounts'>): ConfirmedEmailKeeper =>
  (emails, req) =>
    flowsFor(req).addressesWithAccounts(emails)
