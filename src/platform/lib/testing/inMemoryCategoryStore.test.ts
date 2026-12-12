import { describeCategoryStoreContract, type CategoryStoreHarness } from './categoryStoreContract'
import { inMemoryCategoryStore } from './inMemoryCategoryStore'

/** The in-memory fake against the categorized trait's contract; ids follow the order given. */
const harness: CategoryStoreHarness = {
  async seed(categories) {
    const entries = categories.map(({ slug, title }, index) => ({
      id: String(index + 1),
      slug,
      title,
    }))
    const ids = Object.fromEntries(entries.map(({ id, slug }) => [slug, id]))
    return { store: inMemoryCategoryStore(entries), ids }
  },
}

describeCategoryStoreContract('the in-memory fake', async () => harness)
