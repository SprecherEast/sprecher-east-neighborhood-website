import { runUseCase } from '@/platform/service'

import type { ConfirmationStore } from '../domain/ports'
import { toLinkStatus } from '../domain/rules'
import { parseConfirmationToken } from '../domain/tokenFormat'
import type { LinkStatus } from '../domain/types'

/**
 * Where a confirmation link stands when its page opens (#391), so a link opened again after
 * confirming says so instead of offering Confirm again. Changes nothing: confirming still takes
 * the button and the robot check (#303). Only someone holding the link can ask, and the answer
 * holds no address. If the read fails, the page offers the button as before. `now` is the time in
 * milliseconds, read by the caller (#1827).
 */
export function getConfirmationLinkStatus(
  store: Pick<ConfirmationStore, 'findByLinkToken'>,
  now: number,
  value: unknown,
): Promise<LinkStatus> {
  const token = parseConfirmationToken(value)
  if (!token) return Promise.resolve('invalid')
  // The page falls back to the Confirm button, whose answer is the real one
  return runUseCase(
    'Reading a confirmation link',
    async () => toLinkStatus(await store.findByLinkToken(token), now),
    'pending',
  )
}
