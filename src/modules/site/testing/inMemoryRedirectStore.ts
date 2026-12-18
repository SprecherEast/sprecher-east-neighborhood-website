import type { ItemAddresses, RedirectStore } from '../domain/ports'
import type { LinkedItem, RedirectDestination } from '../domain/redirect'

/**
 * An in-memory store of redirects and of the addresses their items are published at, for tests of
 * what follows a redirect. A redirect keeps only the editor's choice (`null`: it leads nowhere);
 * an item keeps its address as a visitor may see it (`null` for a draft, a deleted item or an
 * unsafe slug), and an item it doesn't hold has none. The contract tests
 * (`redirectStoreContract.ts`) hold it to the real store's behavior.
 */

/** A redirect as the fake keeps it: where it starts, and where the editor chose to send it. */
export type FakeRedirect = { from: string; to: RedirectDestination | null }

/** An item as the fake keeps it: its address as a visitor may see it, or `null`. */
export type FakeItem = LinkedItem & { address: string | null }

/** What the fake holds. Anything left out is empty. */
export type FakeRedirects = { redirects?: readonly FakeRedirect[]; items?: readonly FakeItem[] }

export function inMemoryRedirectStores({ redirects = [], items = [] }: FakeRedirects = {}): {
  redirects: RedirectStore
  itemAddresses: ItemAddresses
} {
  return {
    redirects: {
      findFrom: async (address) => redirects.find(({ from }) => from === address)?.to ?? null,
    },
    itemAddresses: {
      addressOf: async ({ type, id }) =>
        items.find((item) => item.type === type && item.id === id)?.address ?? null,
    },
  }
}
