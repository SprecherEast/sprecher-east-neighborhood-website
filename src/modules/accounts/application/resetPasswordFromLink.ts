import { runAction } from '@/platform/service'

import type { ResetPasswordValues } from '../domain/credentials'
import type { AccountStore } from '../domain/ports'
import { serverError, type ActionResult, type ResetPasswordFailure } from '../domain/types'

/**
 * Sets a new password from a reset link. A used, unknown or expired link is one failure. The store
 * ends the account's sessions and signs nobody in: the person signs in with the new password next.
 */
export function resetPasswordFromLink(
  accounts: AccountStore,
  { token, newPassword }: ResetPasswordValues,
): Promise<ActionResult<ResetPasswordFailure>> {
  return runAction<ResetPasswordFailure>(
    'Password reset',
    async () => {
      const outcome = await accounts.setPasswordFromLink({ token, newPassword })
      return outcome === 'set' ? { ok: true } : { ok: false, failure: outcome }
    },
    serverError,
  )
}
