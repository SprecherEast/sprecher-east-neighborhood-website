import { describeSearchIndexContract } from './contract/search'
import { fakeSearchEntry, inMemorySearchIndex } from './inMemorySearchIndex'

/**
 * The in-memory fake against the search index's contract; ids follow the order of the seed. It
 * holds only what a visitor may see, so a hidden entry is never put in it and an unpublished edit
 * is ignored, as the fake post store does.
 */
describeSearchIndexContract('the in-memory fake', async () => ({
  async seed(entries) {
    return inMemorySearchIndex(
      entries.flatMap(
        (
          {
            kind,
            slug,
            title,
            metaTitle = null,
            description = null,
            cancelled,
            hidden,
            categories = [],
          },
          index,
        ) =>
          hidden
            ? []
            : fakeSearchEntry(
                {
                  id: String(index + 1),
                  kind,
                  slug: slug ?? '',
                  title,
                  description,
                  cancelled: cancelled === true,
                  categories: categories.map((category) => ({ id: category, title: category })),
                },
                metaTitle,
              ),
      ),
    )
  },
}))
