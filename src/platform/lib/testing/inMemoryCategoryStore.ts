import {
  readLineage,
  type CategoryEntry,
  type CategoryLineage,
  type CategoryStore,
} from '../categorized'

/** A category the fake holds: an entry, and where it sits in the tree when the test needs that. */
export type InMemoryCategory = CategoryEntry & Partial<Omit<CategoryLineage, 'id'>>

/** A store of `categories`, for use-case tests; `testing/categoryStoreContract.ts` holds it to the real one. */
export function inMemoryCategoryStore(categories: readonly InMemoryCategory[] = []): CategoryStore {
  const entries = (found: readonly InMemoryCategory[]): CategoryEntry[] =>
    found.map(({ id, slug, title }) => ({ id, slug, title }))

  return {
    async findByIds(ids) {
      return entries(categories.filter(({ id }) => ids.includes(id)))
    },

    async findIdBySlug(slug) {
      return categories.find((category) => category.slug === slug)?.id ?? null
    },

    async findBySlugs(slugs) {
      return entries(categories.filter(({ slug }) => slugs.includes(slug)))
    },

    async findLineage(ids) {
      return readLineage(ids, async (level) =>
        categories
          .filter(({ id }) => level.includes(id))
          .map(({ id, parentId = null, defaultPicture = null }) => ({
            id,
            parentId,
            defaultPicture,
          })),
      )
    },
  }
}
