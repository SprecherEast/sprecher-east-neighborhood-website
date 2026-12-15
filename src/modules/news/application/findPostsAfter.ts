import type { FeedMore } from '@/platform/lib'

import type { PostBookmark } from '../domain/bookmark'
import { NEWS_LIST, POSTS_PAGE_SIZE } from '../domain/listing'
import type { PostStore } from '../domain/ports'
import type { PostSummary } from '../domain/types'

/** The posts of the News list after the bookmark `after` ("Load more", #125), a page at a time. */
export function findPostsAfter(
  posts: Pick<PostStore, 'findAfter'>,
  after: PostBookmark,
): Promise<FeedMore<PostSummary>> {
  return posts.findAfter({ ...NEWS_LIST, after, limit: POSTS_PAGE_SIZE })
}
