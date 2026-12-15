import { parseEmailAddress } from '@/platform/lib'

import type { ConfirmationStore } from '../domain/ports'

/**
 * Whether the address someone typed was confirmed (#183). False for anything that isn't one
 * address, which reads nothing. It reads with the store it is given; the confirmer's binding hands
 * it one on a request with a transaction of its own.
 */
export async function isAddressConfirmed(
  store: Pick<ConfirmationStore, 'findByAddress'>,
  value: unknown,
): Promise<boolean> {
  const address = parseEmailAddress(value)
  if (!address) return false
  return Boolean((await store.findByAddress(address))?.confirmedAt)
}
