import type { AccountId } from '../domain/ids'
import type { AccountCmsFlows, AccountHousekeeping } from '../domain/ports'
import { inMemoryAccountStore } from './inMemoryAccountStore'

/*
 * The flows a CMS hook asks for, recording each note instead of sending it (#1901), with the checks
 * and clean-up of an in-memory store (#1902): the hook tests hand it as the flows of the hook's own
 * request, as `cms.ts` binds the real ones. With no store given, an empty one's.
 */
export type RecordingHookFlows = AccountCmsFlows & {
  /** Each passkey removal the flows were told of, in order. */
  readonly removed: { account: AccountId; label: string }[]
  /** Each account whose reset the flows were told of, in order. */
  readonly resets: AccountId[]
}

export function recordingHookFlows(
  housekeeping: AccountHousekeeping = inMemoryAccountStore([]).housekeeping,
): RecordingHookFlows {
  const removed: RecordingHookFlows['removed'] = []
  const resets: AccountId[] = []
  return {
    ...housekeeping,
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
