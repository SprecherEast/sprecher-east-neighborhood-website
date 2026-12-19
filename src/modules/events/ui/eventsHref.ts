import { isAddressSegment } from '@/platform/lib'
import { documentHref } from '@/platform/lib/documentHref'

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

/**
 * The address an event is published at, from the slug its store gave, for another area's redirect
 * (#1919). `null` when there is no slug, or it isn't one safe part of an address, so a redirect
 * never leads off the site or up a level.
 */
export function eventAddress(slug: string | null): string | null {
  return isAddressSegment(slug) ? documentHref('events', slug) : null
}
