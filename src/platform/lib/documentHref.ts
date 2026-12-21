import { isAddressSegment } from './addressSegment'

/** The page whose slug is `home` is the site's front page, served at `/`. */
export const HOME_PAGE_SLUG = 'home'

/**
 * Where a piece of content lives on the site: pages at the root (the home page at `/`), every other
 * content type under its own path (`posts`, `events`). The one place that rule is written.
 */
export function documentHref(contentType: string, slug: string): string {
  if (contentType !== 'pages') return `/${contentType}/${slug}`
  return slug === HOME_PAGE_SLUG ? '/' : `/${slug}`
}

/**
 * The address of a piece of content from the slug a store gave, for a redirect: `documentHref`, or
 * `null` when there is no slug or it isn't one safe part of an address, so a redirect never leads
 * off the site or up a level.
 */
export function safeDocumentHref(contentType: string, slug: unknown): string | null {
  return isAddressSegment(slug) ? documentHref(contentType, slug) : null
}
