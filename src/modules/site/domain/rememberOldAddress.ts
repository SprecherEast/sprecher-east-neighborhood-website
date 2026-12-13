import type { AddressStore, ItemRef } from './addressStore'

/**
 * A published item that has just taken an address: its first publish, or a rename, with the
 * address visitors knew before.
 */
export type Arrival = { item: ItemRef; address: string; earlierAddress?: string }

/**
 * Keeps shared and bookmarked links working (#838). The address an item takes is the item's
 * alone, so every redirect from it to an item (this one or another) goes: an item that takes a
 * freed address is shown there, and two items that swap addresses can't loop. A custom redirect
 * an admin set stays, at the address an item takes and at the one it leaves. After a rename, the earlier address leads to the item itself, so every
 * address it ever had follows it, however often it is renamed.
 */
export async function rememberOldAddress(
  { item, address, earlierAddress }: Arrival,
  store: AddressStore,
): Promise<void> {
  const taken = (await store.startingAt(address)).filter(({ target }) => target !== null)
  for (const { id } of taken) await store.remove(id)

  if (earlierAddress !== undefined) {
    const leaving = await store.startingAt(earlierAddress)
    // A custom redirect an admin set at the address the item leaves is theirs: leave it alone
    if (!leaving.some(({ target }) => target === null)) await store.sendTo(earlierAddress, item)
  }
  store.forgetCached(item, taken.length > 0)
}
