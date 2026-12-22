import type { NewsShelf } from '../domain/current'

/*
 * The addresses of the News list and Past news (#1817) and their numbered no-JavaScript pages.
 * Screens build them here, at the edge, so the core holds no route (#1827). Past news sits outside
 * `/posts/<slug>`, so no post's address can ever be the archive's.
 */

const SHELF_PATH = { current: '/posts', past: '/past-news' } as const satisfies Record<
  NewsShelf,
  string
>

/** A shelf's page, or its numbered page `page` past the first. */
export function newsListHref(shelf: NewsShelf, page = 1): string {
  return page > 1 ? `${SHELF_PATH[shelf]}/page/${page}` : SHELF_PATH[shelf]
}
