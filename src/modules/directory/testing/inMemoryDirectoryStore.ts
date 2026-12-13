import type { DirectoryStore } from '../domain/ports'
import type { FaqEntry, ResourceSummary } from '../domain/types'

/*
 * The in-memory fake of the Directory storage port (#1862): keeps each entry with its `order` and
 * whether a visitor may see it, in the order it was added (the last one given is the newest), so
 * tests run without Payload. The contract suite holds it to the same promises as the Payload store.
 */

/** A held entry: what the store lists, its `order`, and `hidden` when a visitor may not see it. */
type Held<Item> = { order: number; hidden?: boolean } & Item

export type HeldFaqEntry = Held<{ entry: FaqEntry }>
export type HeldResource = Held<{ resource: ResourceSummary }>

/** What a visitor may see, lowest `order` first, and the same `order` newest first. */
const visibleInOrder = <Item>(held: Held<Item>[]) =>
  held
    .map((item, added) => ({ item, added }))
    .filter(({ item }) => !item.hidden)
    .sort((a, b) => a.item.order - b.item.order || b.added - a.added)
    .map(({ item }) => item)

export function inMemoryDirectoryStore({
  faq = [],
  resources = [],
}: {
  faq?: HeldFaqEntry[]
  resources?: HeldResource[]
} = {}): DirectoryStore {
  return {
    async listFaqEntries() {
      return visibleInOrder(faq).map(({ entry }) => ({ ...entry }))
    },
    async listResources() {
      return visibleInOrder(resources).map(({ resource }) => ({ ...resource }))
    },
  }
}
