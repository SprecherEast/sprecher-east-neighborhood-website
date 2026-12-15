import { toConfirmedCutoff, toUnconfirmedCutoff } from '@/platform/lib'

import type { ConfirmationStore } from '../domain/ports'
import type { ConfirmationsDeleted } from '../domain/types'

/**
 * Asked before a confirmed address is deleted: of these addresses, which does another area still
 * need (a message that is still kept, an account)? Those stay. `cms.ts` binds each keeper
 * `payload.config.ts` hands it to the request the retention task runs in.
 */
export type ConfirmedAddressKeeper = (addresses: readonly string[]) => Promise<ReadonlySet<string>>

/**
 * Applies the owner's retention rules to the confirmed and unconfirmed addresses (#274), at `now`:
 * - an address never confirmed goes 48 hours after its last link;
 * - a confirmed one goes 12 months after it was confirmed, unless a keeper still needs it (a
 *   message still kept, which means one from the last 12 months or on hold; an account).
 * A keeper that fails stops the run before anything confirmed is deleted; the next run tries
 * again. Each delete re-checks its condition in the store, so a fresh link or confirmation in
 * between survives.
 */
export async function deleteExpiredConfirmations(
  store: Pick<
    ConfirmationStore,
    'deleteUnconfirmedLastSentBefore' | 'listConfirmedBefore' | 'deleteStillConfirmedBefore'
  >,
  keepers: readonly ConfirmedAddressKeeper[],
  now: number,
): Promise<ConfirmationsDeleted> {
  const unconfirmed = await store.deleteUnconfirmedLastSentBefore(toUnconfirmedCutoff(now))

  const cutoff = toConfirmedCutoff(now)
  const candidates = await store.listConfirmedBefore(cutoff)
  if (candidates.length === 0) return { unconfirmed, confirmed: 0 }

  const addresses = candidates.map(({ address }) => address)
  const kept = new Set<string>()
  for (const keeper of keepers) {
    for (const address of await keeper(addresses)) kept.add(address)
  }
  const expired = candidates.filter(({ address }) => !kept.has(address)).map(({ id }) => id)
  // A message stored while the keepers run, after they answered, isn't seen: its sender keeps
  // that message but may be asked to confirm once more next time. Accepted on #327 (a window of
  // milliseconds in an hourly run; closing it would mean writing to the confirmation on every
  // message)
  return { unconfirmed, confirmed: await store.deleteStillConfirmedBefore(expired, cutoff) }
}
