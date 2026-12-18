import { isAddressSegment } from '@/platform/lib'
import { documentHref } from '@/platform/lib/documentHref'

import type { AddressStore } from '../domain/addressStore'
import {
  LINKED_ITEM_CONTENT_TYPES,
  type LinkedItem,
  type LinkedItemType,
  type RedirectDestination,
} from '../domain/redirect'
import { rememberOldAddress } from '../domain/rememberOldAddress'
import { inMemoryRedirectStores, type FakeItem, type FakeRedirect } from './inMemoryRedirectStore'
import { describeRedirectStoreContract, type SeedDestination } from './redirectStoreContract'

/**
 * The in-memory fake against the redirect store's contract. A published item with a safe slug
 * holds its address; a draft, a deleted item and an unsafe slug hold none. A rename leaves what
 * the domain rule of #838 leaves (`rememberOldAddress`), run over the fake's redirects. The fake
 * keeps only the editor's choice, so a seeded leftover is not stored.
 */

type Row = FakeRedirect & { id: number }

/** The redirects as the rename rule keeps them: each with a row id, an item's id a number. */
function addressStoreOver(rows: Row[]): AddressStore {
  let next = 1
  return {
    startingAt: async (from) =>
      rows
        .filter((row) => row.from === from)
        .map(({ id, to }) => ({
          id,
          target: to?.kind === 'item' ? { kind: to.item.type, id: Number(to.item.id) } : null,
        })),
    remove: async (id) =>
      void rows.splice(
        rows.findIndex((row) => row.id === id),
        1,
      ),
    sendTo: async (from, { kind, id }) => {
      const item: LinkedItem = { type: kind as LinkedItemType, id: String(id) }
      const known = rows.find((row) => row.from === from)
      if (known) known.to = { kind: 'item', item }
      else rows.push({ id: next++, from, to: { kind: 'item', item } })
    },
    forgetCached: () => undefined,
  }
}

describeRedirectStoreContract('the in-memory fake', async () => ({
  seed: async ({ items = {}, redirects = [] }) => {
    const linked = new Map<string, LinkedItem>()
    const held: FakeItem[] = []
    const rows: Row[] = []
    const renames = addressStoreOver(rows)

    for (const [name, seeded] of Object.entries(items)) {
      const { type, slug, renamedFrom = [], state = 'published' } = seeded
      const item: LinkedItem = { type, id: String(linked.size + 1) }
      linked.set(name, item)
      const href = (at: string) => documentHref(LINKED_ITEM_CONTENT_TYPES[type], at)
      const visible = state === 'published' && isAddressSegment(slug)
      held.push({ ...item, address: visible ? href(slug) : null })

      // Published at its first slug, then renamed through each, as the listener sees it
      const ref = { kind: type, id: Number(item.id) }
      const slugs = [...renamedFrom, slug]
      await rememberOldAddress({ item: ref, address: href(slugs[0]) }, renames)
      for (const [at, earlier] of slugs.slice(1).map((now, i) => [now, slugs[i]])) {
        await rememberOldAddress(
          { item: ref, address: href(at), earlierAddress: href(earlier) },
          renames,
        )
      }
    }

    const itemOf = (name: string): LinkedItem => {
      const item = linked.get(name)
      if (!item) throw new Error(`No item named ${name} was seeded.`)
      return item
    }
    const toDestination = (to?: SeedDestination): RedirectDestination | null => {
      if (!to) return null
      if ('address' in to) return { kind: 'address', address: to.address }
      return { kind: 'item', item: itemOf(to.item) }
    }
    const stored = [...rows, ...redirects.map(({ from, to }) => ({ from, to: toDestination(to) }))]

    return { ...inMemoryRedirectStores({ redirects: stored, items: held }), itemOf }
  },
}))
