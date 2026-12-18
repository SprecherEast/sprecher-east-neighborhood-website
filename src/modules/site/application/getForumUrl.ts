import { toForumUrl } from '../domain/forum'
import type { NavigationStore } from '../domain/ports'

/** The forum's address from the footer, or `null` when none is set or it isn't https. */
export async function getForumUrl(
  store: Pick<NavigationStore, 'getFooter'>,
): Promise<string | null> {
  const { forumAddress } = await store.getFooter()
  return toForumUrl(forumAddress)
}
