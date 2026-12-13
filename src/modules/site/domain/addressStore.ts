/** An item with its own address, as the redirects point at it: its kind of content and its id. */
export type ItemRef = { readonly kind: string; readonly id: number }

/** A redirect that starts at an address, and the item it sends visitors to, if it is one. */
export type StoredRedirect = { readonly id: number; readonly target: ItemRef | null }

/**
 * Where the redirects for renamed items are kept: the port the rule that remembers an item's
 * old addresses needs. Redirects are Site pages' own content.
 */
export type AddressStore = {
  /** Every redirect that starts at `from`. */
  startingAt(from: string): Promise<StoredRedirect[]>
  remove(redirectId: number): Promise<void>
  /** Makes `from` lead to `item`: a new redirect, or the existing one pointed at it. */
  sendTo(from: string, item: ItemRef): Promise<void>
  /** Lets what the site cached about the redirects or the item be read afresh. */
  forgetCached(item: ItemRef, redirectsChanged: boolean): void
}
