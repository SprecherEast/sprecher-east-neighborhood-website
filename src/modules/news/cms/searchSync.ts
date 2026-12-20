import type { BeforeSync, DocToSync } from '@payloadcms/plugin-search/types'
import type { Payload } from 'payload'

import type { CategoryStore } from '@/platform/lib'
import { payloadCategoryStore } from '@/platform/payload/categoryStore'
import { toItemId } from '@/platform/payload/storedId'

/** A category as a search entry copies it: the id as text and the title (`searchFields.ts`). */
type CategoryCopy = { relationTo: 'categories'; categoryID: string; title: string }

/**
 * The search plugin's hook, which shapes each entry as a post or an event is saved. Categories
 * belong to the shared content base (decision 0026 §1.7), so the hook reads the ones saved as ids
 * through the categorized trait's port, over the save's Payload (`categoriesFor`), and queries no
 * category itself (rule D3, #1878).
 */
export function createBeforeSync(categoriesFor: (payload: Payload) => CategoryStore): BeforeSync {
  return async ({ req, originalDoc, searchDoc }) => {
    const {
      doc: { relationTo: collection },
    } = searchDoc

    const { slug, id, categories, title, meta, cancelled, sourceName, sourceUrl } = originalDoc

    const modifiedDoc: DocToSync = {
      ...searchDoc,
      slug,
      meta: {
        ...meta,
        title: meta?.title || title,
        image: meta?.image?.id || meta?.image,
        description: meta?.description,
      },
      // Events have `cancelled`, posts don't (#471); both may name a source (#123, #492)
      cancelled: cancelled === true,
      sourceName: sourceName ?? null,
      sourceUrl: sourceUrl ?? null,
      categories: [],
    }

    if (Array.isArray(categories) && categories.length > 0) {
      modifiedDoc.categories = await copyCategories(
        categories,
        categoriesFor(req.payload),
        (category) =>
          req.payload.logger.error(
            `Category ${category} not found when syncing ${collection} ${id} to search`,
          ),
      )
    }

    return modifiedDoc
  }
}

/**
 * The entry's copies of `categories`, in the editor's order: a loaded category as it is, one saved
 * as an id looked up in `store` (one read for all of them), and one the store doesn't have
 * reported to `notFound` and left out.
 */
async function copyCategories(
  categories: unknown[],
  store: CategoryStore,
  notFound: (id: unknown) => void,
): Promise<CategoryCopy[]> {
  const isId = (value: unknown): value is number | string =>
    typeof value === 'number' || typeof value === 'string'
  const ids = categories.flatMap((category) =>
    category && isId(category) ? [toItemId(category)] : [],
  )
  const found = new Map(
    (ids.length > 0 ? await store.findByIds(ids) : []).map(({ id, title }) => [id, title]),
  )

  return categories.flatMap((category): CategoryCopy[] => {
    if (!category) return []
    if (isId(category)) {
      const title = found.get(toItemId(category))
      if (title === undefined) {
        notFound(category)
        return []
      }
      return [{ relationTo: 'categories', categoryID: toItemId(category), title }]
    }
    const { id, title } = category as { id: number | string; title: string }
    return [{ relationTo: 'categories', categoryID: toItemId(id), title }]
  })
}

/** The hook the search options use, reading categories through the adapter kit's store. */
export const beforeSyncWithSearch = createBeforeSync((payload) =>
  payloadCategoryStore(async () => payload),
)
