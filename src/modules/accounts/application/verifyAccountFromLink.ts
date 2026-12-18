import type { HumanVerifier } from '@/platform/lib'
import { runAction, runUseCase } from '@/platform/service'

import type { VerifyAccountValues } from '../domain/credentials'
import type { SignUpStore } from '../domain/ports'
import { serverError, type ActionResult, type VerifyAccountFailure } from '../domain/types'

/**
 * Confirms an account from its link (#187), once the robot check passes (#303): the page's
 * Confirm button sends its token, so a mail scanner that opens the link, or runs the page,
 * confirms nothing. An unknown or used link is one failure. A link resent after a second sign-up
 * needs a password first (#289): without one the answer is `needs-password` and the link stays
 * unused; with one, the store sets it as the account's password, then confirms the account. Only
 * the mailbox's owner holds the link, so only they set it. Once confirmed, the store remembers the
 * link, so the same link pressed again answers `already-verified` rather than a dead link (#391).
 * The store answers in these words (`domain/ports.ts`); it throws only when it fails on its side,
 * the one failure logged.
 */
export async function verifyAccountFromLink(
  signUps: SignUpStore,
  { token, newPassword }: VerifyAccountValues,
  robotCheckToken: string | null,
  verifier: HumanVerifier,
): Promise<ActionResult<VerifyAccountFailure>> {
  if (verifier.isEnabled()) {
    const check = await verifier.verify(robotCheckToken)
    if (!check.ok) {
      console.warn(`Account verification robot check failed (${check.reason})`)
      return { ok: false, failure: 'robot-check' }
    }
  }
  return runAction<VerifyAccountFailure>(
    'Account verification',
    async () => {
      const pending = await signUps.findPendingConfirmation(token)
      if (!pending && (await signUps.wasConfirmedWith(token))) {
        return { ok: false, failure: 'already-verified' }
      }
      if (pending?.setsPassword) {
        if (!newPassword) return { ok: false, failure: 'needs-password' }
        const set = await signUps.setPasswordBeforeConfirming(pending.account, newPassword)
        if (set !== 'set') return { ok: false, failure: set }
      }
      const outcome = await signUps.confirm(token)
      if (outcome !== 'confirmed') return { ok: false, failure: outcome }
      if (pending) {
        // The account is confirmed either way; only the "already confirmed" answer is lost
        await runUseCase(
          'Recording a used verification link',
          () => signUps.rememberConfirmedLink(pending.account, token),
          undefined,
        )
      }
      return { ok: true }
    },
    serverError,
  )
}
