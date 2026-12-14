import { describeCategoryStoreContract, type CategoryStoreHarness } from './categoryStoreContract'
import { inMemoryCategoryStore } from './inMemoryCategoryStore'

/** The in-memory fake against the categorized trait's contract; ids follow the order given. */
const harness: CategoryStoreHarness = {
  async seed(categories) {
    const ids = Object.fromEntries(categories.map(({ slug }, index) => [slug, String(index + 1)]))
    const pictures = Object.fromEntries(
      categories.flatMap(({ picture }) => (picture ? [[picture, `picture-${picture}`]] : [])),
    )
    const entries = categories.map(({ slug, title, parent, picture }) => ({
      id: ids[slug] ?? '',
      slug,
      title,
      parentId: parent ? (ids[parent] ?? null) : null,
      defaultPicture: picture ? (pictures[picture] ?? null) : null,
    }))
    return { store: inMemoryCategoryStore(entries), ids, pictures }
  },
}

describeCategoryStoreContract('the in-memory fake', async () => harness)
