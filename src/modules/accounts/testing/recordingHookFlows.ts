import type { AccountId } from '../domain/ids'
import type { AccountHookFlows } from '../domain/ports'

/*
 * The flows a CMS hook asks for, recording each call instead of sending a note (#1901): the hook
 * tests hand it as the flows of the hook's own request, as `cms.ts` binds the real ones.
 */
export type RecordingHookFlows = AccountHookFlows & {
  /** Each passkey removal the flows were told of, in order. */
  readonly removed: { account: AccountId; label: string }[]
  /** Each account whose reset the flows were told of, in order. */
  readonly resets: AccountId[]
}

export function recordingHookFlows(): RecordingHookFlows {
  const removed: RecordingHookFlows['removed'] = []
  const resets: AccountId[] = []
  return {
    removed,
    resets,
    async passkeyWasRemoved(passkey) {
      removed.push(passkey)
    },
    async passwordWasReset(account) {
      resets.push(account)
    },
  }
}
