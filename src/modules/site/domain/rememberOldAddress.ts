import type { AddressStore, ItemRef } from './addressStore'

/** A published item that was renamed: where it is now, and where visitors knew it. */
export type Rename = { item: ItemRef; address: string; earlierAddress: string }

const sameItem = (a: ItemRef | null, b: ItemRef) => a?.kind === b.kind && a.id === b.id

/**
 * Keeps shared and bookmarked links working after a rename (#838): the earlier address now leads
 * to the item itself, so every address it ever had follows it, however often it is renamed.
 * An address the item returns to loses its redirect to the item, so it can't loop. A redirect that
 * sends visitors to another item or a custom address stays, unless the item takes that address
 * itself, and the earlier address is always the item's.
 */
export async function rememberOldAddress(
  { item, address, earlierAddress }: Rename,
  store: AddressStore,
): Promise<void> {
  const loops = (await store.startingAt(address)).filter(({ target }) => sameItem(target, item))
  for (const { id } of loops) await store.remove(id)

  await store.sendTo(earlierAddress, item)
  store.forgetCached(item, loops.length > 0)
}
