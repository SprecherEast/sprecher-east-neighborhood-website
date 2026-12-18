import { isSitePath } from '@/platform/lib/linkAddress'

import type { ItemAddresses, RedirectStore } from '../domain/ports'

/**
 * Where a request for `address` goes, from the redirects editors set and the ones a rename
 * leaves: the address the editor typed, or the address of the page, post or event it leads to.
 * `null` when no redirect starts at `address`, when its item isn't one a visitor may see, so a
 * redirect never reveals a draft, when the item's address is the one asked for, so a redirect
 * never loops, or when it isn't a path on this site by the kernel's one rule (`isSitePath`), so a
 * redirect to an item never leads off it (#838). The stores give the addresses; this builds none
 * (decision 0026 §3.2, #1917).
 */
export async function getRedirectTarget(
  redirects: RedirectStore,
  itemAddresses: ItemAddresses,
  address: string,
): Promise<string | null> {
  const destination = await redirects.findFrom(address)
  if (!destination) return null
  if (destination.kind === 'address') return destination.address

  const target = await itemAddresses.addressOf(destination.item)
  if (target === null || !isSitePath(target)) return null
  return target === address ? null : target
}
