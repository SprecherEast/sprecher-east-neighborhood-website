import { describePostStoreContract, type PostStoreHarness } from './postStoreContract'
import { fakePost, inMemoryPostStore, type StoredFakePost } from './inMemoryPostStore'

/**
 * The in-memory fake against the News read port's contract. It holds only what a visitor may see,
 * so a hidden post is simply never put in it; ids follow the order posts are given in.
 */
const harness: PostStoreHarness = {
  async seed({ posts, categories = [] }) {
    const categoryIds = Object.fromEntries(
      categories.map(({ key }, index) => [key, String(index + 1)]),
    )
    const postIds = Object.fromEntries(posts.map(({ slug }, index) => [slug, String(index + 1)]))
    const held: StoredFakePost[] = posts
      .filter(({ hidden }) => !hidden)
      .map(
        ({
          slug,
          publishedAt,
          currentUntil = null,
          categories: keys = [],
          authors = [],
          related = [],
        }) =>
          fakePost({
            id: postIds[slug] ?? '',
            slug,
            publishedAt,
            currentUntil,
            authors,
            relatedIds: related.map((relatedSlug) => postIds[relatedSlug] ?? ''),
            categories: keys.map((key) => ({
              id: categoryIds[key] ?? '',
              title: categories.find((category) => category.key === key)?.title ?? '',
            })),
          }),
      )
    return {
      store: inMemoryPostStore(held),
      postIds,
      categoryIds,
      async remove(slug) {
        const index = held.findIndex((post) => post.slug === slug)
        if (index >= 0) held.splice(index, 1)
      },
    }
  },
}

describePostStoreContract('the in-memory fake', async () => harness)
