import type { EventScope } from '../domain/scope'

/*
 * The Events pages' addresses (#122, decision 0015): /events, each category's page and their
 * numbered no-JavaScript list pages. Screens build them here, at the edge, so the core holds no
 * route (#1827).
 */

/** /events, or the page of one category. */
export function eventsHref(categorySlug?: string | null): string {
  return categorySlug ? `/events/category/${categorySlug}` : '/events'
}

/** A numbered no-JavaScript page of a listing, inside a category's pages when one is given. */
export function eventsListHref(
  scope: EventScope,
  page: number,
  categorySlug?: string | null,
): string {
  return categorySlug
    ? `/events/category/${categorySlug}/list/${scope}/${page}`
    : `/events/list/${scope}/${page}`
}
