import type { BackgroundTasks, HumanVerifier } from '@/platform/lib'

import type { ForgotPasswordValues } from '../domain/credentials'
import type { AccountStore } from '../domain/ports'
import { RESET_REQUEST_LIMITS } from '../domain/requestLimits'
import type { ActionResult, ForgotPasswordFailure } from '../domain/types'
import { createRequestGuard, type PublicRequest } from './guardPublicRequest'

const guard = createRequestGuard('Password reset request', RESET_REQUEST_LIMITS)

/**
 * Emails a reset link if an account uses the email (#269). First the limits and the robot check
 * (#282); none of them depends on the email. Then the answer comes back at once and the store
 * sends the link after it, as a background task (`background`), so an existing and an unknown
 * email answer in the same time, and the same way even when sending fails
 * (docs/guidelines/security-access.md). A failure is logged instead. `now` is the moment the
 * composition root read for this request.
 */
export async function requestPasswordReset(
  accounts: AccountStore,
  now: Date,
  { email }: ForgotPasswordValues,
  request: PublicRequest,
  verifier: HumanVerifier,
  background: BackgroundTasks,
): Promise<ActionResult<ForgotPasswordFailure>> {
  const blocked = await guard(request, verifier, now)
  if (blocked) return { ok: false, failure: blocked }

  background.run('Password reset request', () => accounts.sendResetLink(email))
  return { ok: true }
}
