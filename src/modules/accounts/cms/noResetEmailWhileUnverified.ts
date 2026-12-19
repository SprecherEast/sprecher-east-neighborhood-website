import type { CollectionBeforeOperationHook } from 'payload'

import type { AccountFlowsFor } from './flows'

/**
 * Sends no reset email to an account whose email isn't verified yet (#187). Payload 3.91's forgot
 * password doesn't check `_verified`, so without this anyone could create an account with someone
 * else's address and have reset emails sent there. The operation still runs and answers as usual
 * (the same answer for every email, so nobody learns an account exists); only its email is off,
 * through the operation's own `disableEmail` option. The reset token it stores reaches nobody.
 *
 * Whether the account awaits confirmation is asked of the flows of its own request (`flowsFor`,
 * bound in `cms.ts`, #1902), which look the address up as Payload does and read `_verified` as its
 * sign-in reads it: accounts from before verification was turned on are verified by the migration
 * that added it.
 */
export const noResetEmailWhileUnverified =
  (flowsFor: AccountFlowsFor): CollectionBeforeOperationHook =>
  async ({ args, operation, req }) => {
    if (operation !== 'forgotPassword') return args
    const email = toLookupEmail(args.data)
    if (!email) return args
    const unverified = await flowsFor(req).isAwaitingConfirmation(email)
    return unverified ? { ...args, disableEmail: true } : args
  }

/** The email the request names, as Payload's forgot password looks it up, or `null`. */
function toLookupEmail(data: unknown): string | null {
  const email = data && typeof data === 'object' && 'email' in data ? data.email : null
  return typeof email === 'string' && email.trim() ? email.trim().toLowerCase() : null
}
