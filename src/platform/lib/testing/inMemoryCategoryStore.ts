import type { CategoryEntry, CategoryStore } from '../categorized'

/** A store of `categories`, for use-case tests; `testing/categoryStoreContract.ts` holds it to the real one. */
export function inMemoryCategoryStore(categories: readonly CategoryEntry[] = []): CategoryStore {
  return {
    async findByIds(ids) {
      return categories.filter(({ id }) => ids.includes(id))
    },

    async findIdBySlug(slug) {
      return categories.find((category) => category.slug === slug)?.id ?? null
    },
  }
}
