import type { ArchiveRequest } from '../domain/archive'
import type { PostStore } from '../domain/ports'
import type { PostSummary } from '../domain/types'

/** How many posts an archive block lists when the editor leaves the limit empty. */
const DEFAULT_LIMIT = 3

/**
 * The posts an archive block lists (the home page's "Recent News"): the newest published posts,
 * optionally in some categories, or the posts the editor picked.
 */
export async function findArchivePosts(
  posts: Pick<PostStore, 'findLatest'>,
  request: ArchiveRequest,
): Promise<PostSummary[]> {
  if (request.source === 'picked') return request.posts

  return posts.findLatest({
    limit: request.limit || DEFAULT_LIMIT,
    categoryIds: request.categoryIds,
  })
}
