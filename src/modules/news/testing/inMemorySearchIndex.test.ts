import { describeSearchIndexContract } from './contract/search'
import { fakeSearchEntry, inMemorySearchIndex } from './inMemorySearchIndex'

/** The in-memory fake against the search index's contract; ids follow the order of the seed. */
describeSearchIndexContract('the in-memory fake', async () => ({
  async seed(entries) {
    return inMemorySearchIndex(
      entries.map(({ kind, slug, title, metaTitle = null, description = null, cancelled }, index) =>
        fakeSearchEntry(
          {
            id: String(index + 1),
            kind,
            slug: slug ?? '',
            title,
            description,
            cancelled: cancelled === true,
          },
          metaTitle,
        ),
      ),
    )
  },
}))
