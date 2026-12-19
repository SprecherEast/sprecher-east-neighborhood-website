import { isAddressSegment } from '@/platform/lib'
import { documentHref } from '@/platform/lib/documentHref'

import type { PostKind, PostSummary } from '../domain/types'

/*
 * Where a card, a sidebar item or the post page links. Screens build the address here, at the
 * edge, from what the summary is and its slug, so the core holds no route (decision 0026 §3.2,
 * #1827); the kernel's `documentHref` is the one place the pattern is written.
 */

/** The content type whose pages each kind of summary lives under. */
const CONTENT_TYPE = { post: 'posts', event: 'events' } as const satisfies Record<PostKind, string>

/** The page a summary links to: the post's, or the event's for an event in search results (#200). */
export function postHref({ kind, slug }: Pick<PostSummary, 'kind' | 'slug'>): string {
  return documentHref(CONTENT_TYPE[kind], slug)
}

/** `post` with the address of its page, for a screen that names it (the post page's metadata). */
export function withPostHref<T extends Pick<PostSummary, 'kind' | 'slug'>>(
  post: T,
): T & { href: string } {
  return { ...post, href: postHref(post) }
}

/**
 * The address a post is published at, from the slug its store gave, for another area's redirect
 * (#1919). `null` when there is no slug, or it isn't one safe part of an address, so a redirect
 * never leads off the site or up a level.
 */
export function postAddress(slug: string | null): string | null {
  return isAddressSegment(slug) ? documentHref('posts', slug) : null
}
