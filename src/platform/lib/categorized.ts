/*
 * The categorized trait of the shared content base (decision 0026 §1.7): categories belong to no
 * business area. An area reads them through this port, never by querying their table (rule D3).
 * The port's types, and the one walk up the tree every store uses (`readLineage`): the Payload
 * adapter kit implements the store (`categoryStore.ts` there) and keeps the base's declared data
 * links beside it (`categoryLinks.ts`, rule D2), and `testing/categoryStoreContract.ts` holds every
 * store to the port. Ids are the kernel's opaque `ItemId`: a store finds nothing for an id it never
 * gave.
 */

import type { ItemId } from './itemId'

/** A category, as stored: its slug and title may be empty, and each reader decides what to show. */
export type CategoryEntry = {
  id: ItemId
  slug: string
  title: string
}

/**
 * A category's place in the tree: the category directly above it, and the picture an item filed
 * under it gets until an editor picks one (its own, not one it takes from a parent).
 */
export type CategoryLineage = {
  id: ItemId
  parentId: ItemId | null
  defaultPicture: ItemId | null
}

/** How many levels of parents a store follows up the tree; deeper trees, or a loop, stop here. */
export const MAX_CATEGORY_DEPTH = 5

/** The categorized trait's read port: what a visitor may see of the categories. */
export type CategoryStore = {
  /** The categories with these ids, in no particular order; an id no category has is left out. */
  findByIds(ids: readonly ItemId[]): Promise<CategoryEntry[]>

  /** The id of the category with exactly `slug`, or `null` when there is none. */
  findIdBySlug(slug: string): Promise<ItemId | null>

  /** The categories with exactly these slugs, in no particular order; an unknown slug is left out. */
  findBySlugs(slugs: readonly string[]): Promise<CategoryEntry[]>

  /**
   * These categories and every parent above them, each once and in no particular order, up to
   * `MAX_CATEGORY_DEPTH` levels of parents; an id no category has is left out.
   */
  findLineage(ids: readonly ItemId[]): Promise<CategoryLineage[]>
}

/**
 * `findLineage` for a store that reads one level at a time: `readLevel` gives the categories with
 * these ids (an unknown id left out), first for `ids`, then for the parents not yet read, until
 * every chain ends or `MAX_CATEGORY_DEPTH` levels of parents are read. Each id is asked for once.
 */
export async function readLineage(
  ids: readonly ItemId[],
  readLevel: (ids: readonly ItemId[]) => Promise<CategoryLineage[]>,
): Promise<CategoryLineage[]> {
  const found = new Map<ItemId, CategoryLineage>()
  const asked = new Set<ItemId>()
  let wanted = [...new Set(ids)]
  for (let level = 0; level <= MAX_CATEGORY_DEPTH && wanted.length > 0; level++) {
    for (const id of wanted) asked.add(id)
    for (const category of await readLevel(wanted)) found.set(category.id, category)
    const parents = [...found.values()].flatMap(({ parentId }) => parentId ?? [])
    wanted = [...new Set(parents)].filter((id) => !asked.has(id))
  }
  return [...found.values()]
}
