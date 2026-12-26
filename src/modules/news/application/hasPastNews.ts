import type { PostStore } from '../domain/ports'

/** Whether Past news holds any post on `today` (#1817): the News list links to it only then. */
export async function hasPastNews(
  posts: Pick<PostStore, 'countPublished'>,
  today: string,
): Promise<boolean> {
  return (await posts.countPublished({ shelf: 'past', today })) > 0
}
