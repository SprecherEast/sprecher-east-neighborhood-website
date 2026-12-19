'use server'

import { startOfToday } from '@/platform/lib/timezone'

import { newsAdapter } from './data/adapter'
import { toPostBookmark } from './domain/bookmark'
import { isNewsShelf } from './domain/current'
import { findPostsAfter } from './application/findPostsAfter'

/**
 * The next posts of a shelf ("Load more"): the News list's on /posts, or Past news's on /past-news
 * (#1817). Those after `cursor`, the bookmark the previous page returned (#125), as of today in the
 * site timezone, read here at the edge; the shelf and the bookmark are checked before the store
 * sees them.
 */
export async function loadMorePosts(cursor: unknown, shelf: unknown = 'current') {
  const after = toPostBookmark(cursor)
  if (!isNewsShelf(shelf) || after === null) throw new Error('Invalid request')
  return findPostsAfter(newsAdapter.posts, startOfToday(), shelf, after)
}
