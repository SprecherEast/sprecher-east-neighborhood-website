import { revalidatePath } from 'next/cache'

import { FAQ_CONTENT, RESOURCE_CONTENT } from '@/modules/directory'
import { EVENT_CONTENT, EVENTS_SITEMAP_CACHE_TAG } from '@/modules/events'
import { POST_CONTENT, POSTS_SITEMAP_CACHE_TAG } from '@/modules/news'
import { PAGE_CONTENT, PAGES_SITEMAP_CACHE_TAG } from '@/modules/site'
import { contentKey, throwFailures, type ContentChange, type ContentChanged } from '@/platform/lib'
import { documentHref } from '@/platform/lib/documentHref'

/*
 * The Next.js adapter of the Content changed port (decision 0026 §3.2, item 20, #1765): the one
 * place that knows which pages and cache tags show an area's content. A CMS hook only announces
 * what changed; this turns it into Next's refreshes. `src/payload.config.ts` binds it to the hooks.
 */

/**
 * One refresh, in order: an address, a route pattern (every page of one `page.tsx`; it names the
 * route groups, since Next tags cached pages with their app path, `(frontend)` included), or a
 * cache tag.
 */
export type Refresh = ['path' | 'route' | 'tag', string]

/**
 * What the composition root passes in: where a CMS page is served (`documentHref`), and how a tag
 * is expired now (`expireCacheTag`, from the Payload adapter kit, which the app shell doesn't
 * import, G10).
 */
export type SiteServices = {
  pageHref: (slug: string) => string
  expireTag: (tag: string) => void
}

// The home page and every CMS page: any of them may hold the "this week" strip (#122) or link to
// a post or page from a block ("top issues", a call to action, #484)
const PAGES_THAT_LINK: Refresh[] = [
  ['path', '/'],
  ['route', '/(frontend)/[slug]'],
]

// Each kind of content, by its key, and what shows it. Every category's page and every list
// page is refreshed, not just the event's: the filter row lists every category with its count,
// and the numbered pages must agree with page 1 after an edit.
const SHOWN_ON: Record<string, (id: string, site: SiteServices) => Refresh[]> = {
  [contentKey(EVENT_CONTENT)]: (slug) => [
    ['path', documentHref('events', slug)],
    ['path', '/events'],
    ['route', '/(frontend)/events/(index)/category/[category]'],
    ['route', '/(frontend)/events/list/[scope]/[page]'],
    ['route', '/(frontend)/events/category/[category]/list/[scope]/[page]'],
    ...PAGES_THAT_LINK,
    ['tag', 'events'],
    ['tag', EVENTS_SITEMAP_CACHE_TAG],
  ],
  [contentKey(POST_CONTENT)]: (slug) => [
    ['path', documentHref('posts', slug)],
    ['path', '/posts'],
    ['route', '/(frontend)/posts/page/[pageNumber]'],
    // A post with a "Current until" day may sit on Past news instead (#1817)
    ['path', '/past-news'],
    ['route', '/(frontend)/past-news/page/[pageNumber]'],
    ...PAGES_THAT_LINK,
    ['tag', POSTS_SITEMAP_CACHE_TAG],
  ],
  [contentKey(PAGE_CONTENT)]: (slug, site) => [
    ['path', site.pageHref(slug)],
    ...PAGES_THAT_LINK,
    ['tag', PAGES_SITEMAP_CACHE_TAG],
  ],
  // One listing each, whichever entry changed; resources show on one page per group (#1245)
  [contentKey(FAQ_CONTENT)]: () => [
    ['path', '/faq'],
    ['tag', 'faq'],
  ],
  [contentKey(RESOURCE_CONTENT)]: () => [
    ['route', '/(frontend)/resources/[group]'],
    ['tag', 'resources'],
  ],
}

/**
 * The refreshes one announcement needs, in order; none for content no page shows. A renamed item
 * also refreshes the address visitors knew, so its cached page goes away (#838): what that
 * address shows beyond the new one's refreshes is already in the list, so only the rest is added.
 */
export function refreshesFor(change: ContentChange, site: SiteServices): Refresh[] {
  const shownOn = SHOWN_ON[contentKey(change)]
  if (!shownOn) return []
  const now = shownOn(change.id, site)
  if (change.previousId === undefined) return now
  const before = shownOn(change.previousId, site).filter(
    ([kind, target]) => !now.some(([k, t]) => k === kind && t === target),
  )
  return [...now, ...before]
}

/**
 * The Content changed port, refreshing through Next.js. Every refresh is tried, so one that fails
 * doesn't leave the other pages stale; what failed is thrown afterwards (#1670).
 */
export function nextContentChanged(site: SiteServices): ContentChanged {
  const run = ([kind, target]: Refresh) => {
    if (kind === 'path') revalidatePath(target)
    else if (kind === 'route') revalidatePath(target, 'page')
    else site.expireTag(target)
  }
  return {
    announce(change) {
      const failures: unknown[] = []
      for (const refresh of refreshesFor(change, site)) {
        try {
          run(refresh)
        } catch (error) {
          failures.push(error)
        }
      }
      throwFailures(failures)
    },
  }
}
