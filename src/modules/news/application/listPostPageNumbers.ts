import { toPageNumbers } from '@/platform/lib'

import { NEWS_LIST, POSTS_PAGE_SIZE } from '../domain/listing'
import type { PostStore } from '../domain/ports'

/** The numbers of the News list's pages (`/posts/page/<n>`), for static pages. */
export async function listPostPageNumbers(
  posts: Pick<PostStore, 'countPublished'>,
): Promise<number[]> {
  return toPageNumbers(await posts.countPublished(NEWS_LIST), POSTS_PAGE_SIZE)
}
