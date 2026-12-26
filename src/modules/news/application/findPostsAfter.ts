import type { FeedMore } from '@/platform/lib'

import type { PostBookmark } from '../domain/bookmark'
import type { NewsShelf } from '../domain/current'
import { POSTS_PAGE_SIZE } from '../domain/listing'
import type { PostStore } from '../domain/ports'
import type { PostSummary } from '../domain/types'

/**
 * The posts of a shelf on `today` after the bookmark `after` ("Load more", #125), a page at a time:
 * the News list's or Past news's (#1817).
 */
export function findPostsAfter(
  posts: Pick<PostStore, 'findAfter'>,
  today: string,
  shelf: NewsShelf,
  after: PostBookmark,
): Promise<FeedMore<PostSummary>> {
  return posts.findAfter({ shelf, today, after, limit: POSTS_PAGE_SIZE })
}
