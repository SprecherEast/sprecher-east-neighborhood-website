import { runUseCase } from '@/platform/service'

import { parseLinkToken } from '../domain/linkToken'
import type { SignUpStore } from '../domain/signUpPorts'
import type { VerificationLinkStatus } from '../domain/types'

/**
 * Where a confirmation link stands when its page opens (#391), so a link opened again after the
 * account was confirmed says so instead of offering Confirm again. Changes nothing: confirming
 * still takes the button and the robot check (#303). If the read fails, the page offers the
 * button as before, and the button gives the real answer.
 */
export function getVerificationLinkStatus(
  signUps: SignUpStore,
  value: unknown,
): Promise<VerificationLinkStatus> {
  const token = parseLinkToken(value)
  if (!token) return Promise.resolve('invalid')
  return runUseCase(
    'Reading a verification link',
    async () => {
      if (await signUps.findPendingConfirmation(token)) return 'pending'
      return (await signUps.wasConfirmedWith(token)) ? 'already-verified' : 'invalid'
    },
    'pending',
  )
}
