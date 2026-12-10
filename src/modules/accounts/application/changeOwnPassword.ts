import { runAction } from '@/platform/service'

import type { PasswordChangeValues } from '../domain/credentials'
import type { AccountStore } from '../domain/ports'
import { serverError, type ActionResult, type PasswordFailure } from '../domain/types'

/**
 * Sets a new password on the signed-in account, once its current password is confirmed (#233).
 * Who that is comes from the session, which the store reads, never from the caller; its other
 * sessions end.
 */
export function changeOwnPassword(
  accounts: AccountStore,
  { currentPassword, newPassword }: PasswordChangeValues,
): Promise<ActionResult<PasswordFailure>> {
  return runAction<PasswordFailure>(
    'Password change',
    async () => {
      const outcome = await accounts.changeOwnPassword({ currentPassword, newPassword })
      return outcome === 'changed' ? { ok: true } : { ok: false, failure: outcome }
    },
    serverError,
  )
}
