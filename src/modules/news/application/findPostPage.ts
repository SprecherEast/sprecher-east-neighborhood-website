import type { FeedPage } from '@/platform/lib'

import { POSTS_PAGE_SIZE } from '../domain/listing'
import type { PostStore } from '../domain/ports'
import type { PostSummary } from '../domain/types'

/** One numbered page of the News list (`/posts` and `/posts/page/<n>`), at the list's page size. */
export function findPostPage(
  posts: Pick<PostStore, 'findPage'>,
  page: number,
): Promise<FeedPage<PostSummary>> {
  return posts.findPage({ page, limit: POSTS_PAGE_SIZE })
}
