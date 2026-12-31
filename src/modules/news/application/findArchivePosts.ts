import type { ArchiveRequest } from '../domain/archive'
import type { PostStore } from '../domain/ports'
import type { PostSummary } from '../domain/types'

/** How many posts an archive block lists when the editor leaves the limit empty. */
const DEFAULT_LIMIT = 3

/**
 * The posts an archive block lists (the home page's "Recent News"): the newest posts current on
 * `today` (#1817), optionally in some categories, or the posts the editor picked, whatever their day.
 */
export async function findArchivePosts(
  posts: Pick<PostStore, 'findLatest'>,
  today: string,
  request: ArchiveRequest,
): Promise<PostSummary[]> {
  if (request.source === 'picked') return request.posts

  return posts.findLatest({
    today,
    limit: request.limit || DEFAULT_LIMIT,
    categoryIds: request.categoryIds,
  })
}
