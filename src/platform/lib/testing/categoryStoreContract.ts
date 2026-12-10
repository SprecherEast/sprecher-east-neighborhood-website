import { beforeAll, describe, expect, it } from 'vitest'

import type { CategoryStore } from '../categorized'
import type { ItemId } from '../itemId'

/*
 * The categorized trait's contract (decision 0026 §1.7, #1778): one suite, run against every store
 * of categories, so the in-memory fake behaves as the real store does. No case names the store it
 * runs on. Runners: `inMemoryCategoryStore.test.ts` (the fake) and
 * `src/platform/payload/categoryStore.test.ts` (Payload).
 */

/** A category to store: its slug is `slug`, its title `title`. */
export type SeedCategory = { slug: string; title: string }

/** A store under test: `seed` replaces every category it holds with these. */
export type CategoryStoreHarness = {
  seed(categories: SeedCategory[]): Promise<{ store: CategoryStore; ids: Record<string, ItemId> }>
}

const CATEGORIES: SeedCategory[] = [
  { slug: 'civic', title: 'Civic' },
  { slug: 'parks', title: 'Parks' },
  { slug: 'parks-and-trails', title: 'Parks and trails' },
]

/** Runs the contract against the store `setup` gives. */
export function describeCategoryStoreContract(
  name: string,
  setup: () => Promise<CategoryStoreHarness>,
) {
  describe(`the categorized trait: ${name}`, () => {
    let harness: CategoryStoreHarness

    beforeAll(async () => {
      harness = await setup()
    }, 60_000)

    it('finds the categories with these ids, with their slug and title', async () => {
      const { store, ids } = await harness.seed(CATEGORIES)
      const found = await store.findByIds([ids.parks ?? '', ids.civic ?? ''])
      const bySlug = (a: { slug: string }, b: { slug: string }) => a.slug.localeCompare(b.slug)

      expect(found.sort(bySlug)).toEqual([
        { id: ids.civic, slug: 'civic', title: 'Civic' },
        { id: ids.parks, slug: 'parks', title: 'Parks' },
      ])
    })

    it('leaves out an id no category has, and finds none for no ids', async () => {
      const { store, ids } = await harness.seed(CATEGORIES)

      expect(await store.findByIds([ids.civic ?? '', '999999'])).toEqual([
        { id: ids.civic, slug: 'civic', title: 'Civic' },
      ])
      expect(await store.findByIds([])).toEqual([])
    })

    it('finds nothing for an id the store never gave, and does not fail on it', async () => {
      const { store, ids } = await harness.seed(CATEGORIES)

      // Ids are opaque: text that is no id of this store names no category
      expect(await store.findByIds(['', 'parks', '-1', '1.5', ids.parks ?? ''])).toEqual([
        { id: ids.parks, slug: 'parks', title: 'Parks' },
      ])
    })

    it('finds a category’s id by its exact slug, and none for a slug no category has', async () => {
      const { store, ids } = await harness.seed(CATEGORIES)

      expect(await store.findIdBySlug('parks')).toBe(ids.parks)
      expect(await store.findIdBySlug('parks-and-trails')).toBe(ids['parks-and-trails'])
      // Not a prefix, not another case
      expect(await store.findIdBySlug('park')).toBeNull()
      expect(await store.findIdBySlug('Parks')).toBeNull()
      expect(await store.findIdBySlug('no-such-category')).toBeNull()
    })
  })
}
