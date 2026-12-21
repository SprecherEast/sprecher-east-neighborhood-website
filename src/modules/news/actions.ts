'use server'

import { newsAdapter } from './data/adapter'
import { toPostBookmark } from './domain/bookmark'
import { findPostsAfter } from './application/findPostsAfter'

/**
 * The next published posts for the /posts listing ("Load more"): those after `cursor`, the
 * bookmark the previous page returned (#125), checked before the store sees it.
 */
export async function loadMorePosts(cursor: unknown) {
  const after = toPostBookmark(cursor)
  if (after === null) throw new Error('Invalid request')
  return findPostsAfter(newsAdapter.posts, after)
}
