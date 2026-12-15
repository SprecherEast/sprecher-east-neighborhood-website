import type { PostStore } from '../domain/ports'
import { recentPostExclusions } from '../domain/related'
import type { PostSummary } from '../domain/types'

/** How many posts "You May Also Like" lists. */
const RECENT_COUNT = 3

/** "You May Also Like" on a post's page: the newest posts the sidebar doesn't already list. */
export function findRecentPosts(
  posts: Pick<PostStore, 'findLatest'>,
  post: Parameters<typeof recentPostExclusions>[0],
): Promise<PostSummary[]> {
  return posts.findLatest({ limit: RECENT_COUNT, excludeIds: recentPostExclusions(post) })
}
