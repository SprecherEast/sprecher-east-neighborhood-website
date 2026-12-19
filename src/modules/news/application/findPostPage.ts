import type { FeedPage } from '@/platform/lib'

import type { NewsShelf } from '../domain/current'
import { POSTS_PAGE_SIZE } from '../domain/listing'
import type { PostStore } from '../domain/ports'
import type { PostSummary } from '../domain/types'

/**
 * One numbered page of a shelf on `today`, at the list's page size: the News list (`/posts` and
 * `/posts/page/<n>`) or Past news (`/past-news` and `/past-news/page/<n>`, #1817).
 */
export function findPostPage(
  posts: Pick<PostStore, 'findPage'>,
  today: string,
  shelf: NewsShelf,
  page: number,
): Promise<FeedPage<PostSummary>> {
  return posts.findPage({ shelf, today, page, limit: POSTS_PAGE_SIZE })
}
