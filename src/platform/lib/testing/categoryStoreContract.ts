import { beforeAll, describe, expect, it } from 'vitest'

import { MAX_CATEGORY_DEPTH, type CategoryLineage, type CategoryStore } from '../categorized'
import type { ItemId } from '../itemId'

/*
 * The categorized trait's contract (decision 0026 §1.7, #1778): one suite, run against every store
 * of categories, so the in-memory fake behaves as the real store does. No case names the store it
 * runs on. Runners: `inMemoryCategoryStore.test.ts` (the fake) and
 * `src/platform/payload/categoryStore.test.ts` (Payload).
 */

/**
 * A category to store: its slug is `slug`, its title `title`. `parent` is the slug of the category
 * above it, seeded before it; `picture` names its default picture, one picture per name.
 */
export type SeedCategory = { slug: string; title: string; parent?: string; picture?: string }

/** What a store gave for a seed: each category's id by its slug, each picture's id by its name. */
export type SeededCategories = {
  store: CategoryStore
  ids: Record<string, ItemId>
  pictures: Record<string, ItemId>
}

/** A store under test: `seed` replaces every category it holds with these. */
export type CategoryStoreHarness = {
  seed(categories: SeedCategory[]): Promise<SeededCategories>
}

const CATEGORIES: SeedCategory[] = [
  { slug: 'civic', title: 'Civic' },
  { slug: 'parks', title: 'Parks' },
  { slug: 'parks-and-trails', title: 'Parks and trails' },
]

/** A small tree: a grandparent with the picture, a parent, a child; a lone one; one with its own. */
const TREE: SeedCategory[] = [
  { slug: 'community', title: 'Community', picture: 'gathering' },
  { slug: 'parks', title: 'Parks', parent: 'community' },
  { slug: 'playgrounds', title: 'Playgrounds', parent: 'parks' },
  { slug: 'civic', title: 'Civic' },
  { slug: 'library', title: 'Library', picture: 'books' },
]

/** A chain two levels deeper than a store follows: `level-0` at the top, each one below the last. */
const CHAIN: SeedCategory[] = Array.from({ length: MAX_CATEGORY_DEPTH + 3 }, (_, level) => ({
  slug: `level-${level}`,
  title: `Level ${level}`,
  ...(level > 0 && { parent: `level-${level - 1}` }),
}))

const byId = (a: { id: ItemId }, b: { id: ItemId }) => a.id.localeCompare(b.id)
const bySlug = (a: { slug: string }, b: { slug: string }) => a.slug.localeCompare(b.slug)

/** The lineage of `slug` in a seed, as a store should give it. */
const lineageOf = (
  { ids, pictures }: SeededCategories,
  slug: string,
  parent: string | null,
  picture: string | null = null,
): CategoryLineage => ({
  id: ids[slug] ?? '',
  parentId: parent === null ? null : (ids[parent] ?? ''),
  defaultPicture: picture === null ? null : (pictures[picture] ?? ''),
})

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

    it('finds the categories with these slugs, leaving out an unknown one', async () => {
      const { store, ids } = await harness.seed(CATEGORIES)
      const found = await store.findBySlugs(['parks', 'no-such-category', 'civic'])

      expect(found.sort(bySlug)).toEqual([
        { id: ids.civic, slug: 'civic', title: 'Civic' },
        { id: ids.parks, slug: 'parks', title: 'Parks' },
      ])
      expect(await store.findBySlugs([])).toEqual([])
    })

    it('finds a category by its exact slug only', async () => {
      const { store, ids } = await harness.seed(CATEGORIES)

      // Not a prefix, not another case
      expect(await store.findBySlugs(['park', 'Parks', 'parks-and'])).toEqual([])
      expect(await store.findBySlugs(['parks-and-trails'])).toEqual([
        { id: ids['parks-and-trails'], slug: 'parks-and-trails', title: 'Parks and trails' },
      ])
    })

    it('gives a child with its parent and grandparent, and the picture only where it is set', async () => {
      const seeded = await harness.seed(TREE)
      const found = await seeded.store.findLineage([seeded.ids.playgrounds ?? ''])

      expect(found.sort(byId)).toEqual(
        [
          lineageOf(seeded, 'playgrounds', 'parks'),
          lineageOf(seeded, 'parks', 'community'),
          lineageOf(seeded, 'community', null, 'gathering'),
        ].sort(byId),
      )
    })

    it('gives a category with no parent alone, with its own picture or none', async () => {
      const seeded = await harness.seed(TREE)
      const { store, ids } = seeded

      expect(await store.findLineage([ids.civic ?? ''])).toEqual([lineageOf(seeded, 'civic', null)])
      expect(await store.findLineage([ids.library ?? ''])).toEqual([
        lineageOf(seeded, 'library', null, 'books'),
      ])
    })

    it('gives each category once when several share their parents', async () => {
      const seeded = await harness.seed(TREE)
      const { store, ids } = seeded
      const found = await store.findLineage([
        ids.playgrounds ?? '',
        ids.parks ?? '',
        ids.library ?? '',
        ids.parks ?? '',
      ])

      expect(found.sort(byId)).toEqual(
        [
          lineageOf(seeded, 'playgrounds', 'parks'),
          lineageOf(seeded, 'parks', 'community'),
          lineageOf(seeded, 'community', null, 'gathering'),
          lineageOf(seeded, 'library', null, 'books'),
        ].sort(byId),
      )
    })

    it('leaves out an id the store never gave, and finds none for no ids', async () => {
      const seeded = await harness.seed(TREE)
      const { store, ids } = seeded

      expect(
        await store.findLineage(['', 'civic', '-1', '1.5', '999999', ids.civic ?? '']),
      ).toEqual([lineageOf(seeded, 'civic', null)])
      expect(await store.findLineage([])).toEqual([])
    })

    it('follows a chain up to the tree’s depth and no further', async () => {
      const seeded = await harness.seed(CHAIN)
      const bottom = CHAIN.length - 1
      const found = await seeded.store.findLineage([seeded.ids[`level-${bottom}`] ?? ''])

      // The category itself, then MAX_CATEGORY_DEPTH levels of parents; the top two are not read
      const read = Array.from({ length: MAX_CATEGORY_DEPTH + 1 }, (_, step) => bottom - step)
      expect(found.sort(byId)).toEqual(
        read.map((level) => lineageOf(seeded, `level-${level}`, `level-${level - 1}`)).sort(byId),
      )
    })
  })
}
