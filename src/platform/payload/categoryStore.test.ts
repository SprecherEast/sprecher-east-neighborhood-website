import { bootPayload, NO_REVALIDATE } from '@/platform/payload/testing/inMemoryPayload'
import {
  describeCategoryStoreContract,
  type CategoryStoreHarness,
} from '@/platform/lib/testing/categoryStoreContract'

import { payloadCategoryStore } from './categoryStore'
import { toItemId } from './storedId'

const write = { overrideAccess: true, context: NO_REVALIDATE }

/** The Payload store against the categorized trait's contract, on in-memory SQLite. */
async function payloadHarness(): Promise<CategoryStoreHarness> {
  const { payload } = await bootPayload()
  const store = payloadCategoryStore(async () => payload)

  // A picture's row alone: the store reads only its id, so no file is uploaded or left behind
  const picture = async (name: string) => {
    const row = await payload.db.create({
      collection: 'media',
      data: { alt: name, license: 'own', filename: `${name}.png`, mimeType: 'image/png' },
    })
    return row.id as number
  }

  return {
    async seed(categories) {
      await payload.delete({ collection: 'categories', where: { id: { exists: true } }, ...write })
      await payload.db.deleteMany({ collection: 'media', where: { id: { exists: true } } })
      const stored: Record<string, number> = {}
      const pictures: Record<string, number> = {}
      for (const { slug, title, parent, picture: name } of categories) {
        if (name && pictures[name] === undefined) pictures[name] = await picture(name)
        const data = {
          slug,
          title,
          parent: parent ? stored[parent] : null,
          defaultImage: name ? pictures[name] : null,
        }
        const { id } = await payload.create({ collection: 'categories', data, ...write })
        stored[slug] = id
      }
      const asItemIds = (ids: Record<string, number>) =>
        Object.fromEntries(Object.entries(ids).map(([key, id]) => [key, toItemId(id)]))
      return { store, ids: asItemIds(stored), pictures: asItemIds(pictures) }
    },
  }
}

describeCategoryStoreContract('the Payload store', payloadHarness)
