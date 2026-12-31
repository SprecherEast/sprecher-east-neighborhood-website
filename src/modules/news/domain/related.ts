import type { ItemId } from '@/platform/lib'

/**
 * The posts "You May Also Like" leaves out: the post being read, and its related posts, which
 * the sidebar already lists above it.
 */
export function recentPostExclusions(post: {
  id: ItemId
  relatedPosts: readonly { id: ItemId }[]
}): ItemId[] {
  return [post.id, ...post.relatedPosts.map(({ id }) => id)]
}
