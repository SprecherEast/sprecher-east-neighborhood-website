import { bootPayload, NO_REVALIDATE } from '@/platform/payload/testing/inMemoryPayload'
import {
  describeCategoryStoreContract,
  type CategoryStoreHarness,
} from '@/platform/lib/testing/categoryStoreContract'

import { payloadCategoryStore } from './categoryStore'

/** The Payload store against the categorized trait's contract, on in-memory SQLite. */
async function payloadHarness(): Promise<CategoryStoreHarness> {
  const { payload } = await bootPayload()
  const store = payloadCategoryStore(async () => payload)
  const write = { overrideAccess: true, context: NO_REVALIDATE }

  return {
    async seed(categories) {
      await payload.delete({ collection: 'categories', where: { id: { exists: true } }, ...write })
      const ids: Record<string, number> = {}
      for (const data of categories) {
        ids[data.slug] = (await payload.create({ collection: 'categories', data, ...write })).id
      }
      return { store, ids }
    },
  }
}

describeCategoryStoreContract('the Payload store', payloadHarness)
