import { toPageNumbers } from '@/platform/lib'

import type { NewsShelf } from '../domain/current'
import { POSTS_PAGE_SIZE } from '../domain/listing'
import type { PostStore } from '../domain/ports'

/**
 * The numbers of a shelf's pages on `today`, for static pages: the News list's
 * (`/posts/page/<n>`) or Past news's (`/past-news/page/<n>`, #1817).
 */
export async function listPostPageNumbers(
  posts: Pick<PostStore, 'countPublished'>,
  today: string,
  shelf: NewsShelf,
): Promise<number[]> {
  return toPageNumbers(await posts.countPublished({ shelf, today }), POSTS_PAGE_SIZE)
}
