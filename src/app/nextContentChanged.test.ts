import { existsSync } from 'node:fs'
import path from 'node:path'

import { beforeEach, describe, expect, it, vi } from 'vitest'

const next = vi.hoisted(() => ({ revalidatePath: vi.fn() }))
vi.mock('next/cache', () => next)

import { documentHref } from '@/platform/lib/documentHref'

import { nextContentChanged, refreshesFor, type Refresh } from './nextContentChanged'

// What the composition root passes in from the adapter kit
const expireTag = vi.fn()
const site = { pageHref: (slug: string) => documentHref('pages', slug), expireTag }
const at = (area: string, type: string, id: string, previousId?: string) =>
  refreshesFor({ area, type, id, ...(previousId && { previousId }) }, site)

// Every CMS page and the home page: any of them may show or link to the item (#122, #484)
const LINKING: Refresh[] = [
  ['path', '/'],
  ['route', '/(frontend)/[slug]'],
]

/*
 * What `main` refreshed before the hooks announced through the port (#1765), call for call and
 * in order, so the set of refreshed pages and tags is unchanged.
 */
describe('refreshesFor, the pages each announcement refreshes', () => {
  it('an event: its page, the listings, every category and list page, the strip’s pages, its tags', () => {
    expect(at('events', 'event', 'potluck')).toEqual([
      ['path', '/events/potluck'],
      ['path', '/events'],
      ['route', '/(frontend)/events/(index)/category/[category]'],
      ['route', '/(frontend)/events/list/[scope]/[page]'],
      ['route', '/(frontend)/events/category/[category]/list/[scope]/[page]'],
      ...LINKING,
      ['tag', 'events'],
      ['tag', 'events-sitemap'],
    ])
  })

  it('a post: its page, the News list, Past news and their numbered pages, every CMS page, the sitemap tag', () => {
    expect(at('news', 'post', 'potluck')).toEqual([
      ['path', '/posts/potluck'],
      ['path', '/posts'],
      ['route', '/(frontend)/posts/page/[pageNumber]'],
      // A post with a "Current until" day may sit on Past news instead (#1817)
      ['path', '/past-news'],
      ['route', '/(frontend)/past-news/page/[pageNumber]'],
      ...LINKING,
      ['tag', 'posts-sitemap'],
    ])
  })

  it('a page: its address, every page that may link to it, the sitemap tag', () => {
    expect(at('site', 'page', 'about')).toEqual([
      ['path', '/about'],
      ...LINKING,
      ['tag', 'pages-sitemap'],
    ])
    expect(at('site', 'page', 'home')).toEqual([
      ['path', '/'],
      ...LINKING,
      ['tag', 'pages-sitemap'],
    ])
  })

  it('a question or a resource: its one listing and its tag, whichever entry changed', () => {
    expect(at('directory', 'faq', '3')).toEqual([
      ['path', '/faq'],
      ['tag', 'faq'],
    ])
    expect(at('directory', 'resource', '9')).toEqual([
      ['route', '/(frontend)/resources/[group]'],
      ['tag', 'resources'],
    ])
  })

  // A renamed item also refreshes the address visitors knew, so its cached page goes away (#838)
  it('also refreshes the earlier address when the announcement names an earlier slug', () => {
    expect(at('events', 'event', 'new', 'old')).toEqual([
      ...at('events', 'event', 'new'),
      ['path', '/events/old'],
    ])
    expect(at('news', 'post', 'new', 'old')).toEqual([
      ...at('news', 'post', 'new'),
      ['path', '/posts/old'],
    ])
    expect(at('site', 'page', 'new', 'old')).toEqual([
      ...at('site', 'page', 'new'),
      ['path', '/old'],
    ])
  })

  it('refreshes the earlier address once, and nothing more for a listing', () => {
    expect(at('directory', 'faq', '3', '2')).toEqual(at('directory', 'faq', '3'))
    expect(at('site', 'page', 'home', 'about')).toEqual([
      ...at('site', 'page', 'home'),
      ['path', '/about'],
    ])
  })

  it('refreshes nothing for content it does not know', () => {
    expect(at('roadmap', 'plan', 'x')).toEqual([])
  })
})

/*
 * A route pattern names a folder under src/app, route groups included: Next tags cached pages with
 * their app path. A pattern that names no page refreshes nothing and says nothing (#122).
 */
describe('the route patterns', () => {
  const routes = [
    at('events', 'event', 'a'),
    at('news', 'post', 'a'),
    at('site', 'page', 'a'),
    at('directory', 'faq', '1'),
    at('directory', 'resource', '1'),
  ]
    .flat()
    .filter(([kind]) => kind === 'route')
    .map(([, pattern]) => pattern)
  it.each(routes)('%s has a page', (route) => {
    expect(existsSync(path.join(process.cwd(), 'src/app', route, 'page.tsx'))).toBe(true)
  })
})

describe('nextContentChanged', () => {
  beforeEach(() => vi.clearAllMocks())

  it('refreshes a path, a route pattern as a page, and expires a tag', () => {
    nextContentChanged(site).announce({ area: 'site', type: 'page', id: 'about' })

    expect(next.revalidatePath.mock.calls).toEqual([
      ['/about'],
      ['/'],
      ['/(frontend)/[slug]', 'page'],
    ])
    expect(expireTag.mock.calls).toEqual([['pages-sitemap']])
  })

  it('tries every refresh when one fails, then throws that failure', () => {
    next.revalidatePath.mockImplementationOnce(() => {
      throw new Error('The pages could not be refreshed.')
    })

    expect(() =>
      nextContentChanged(site).announce({ area: 'news', type: 'post', id: 'a' }),
    ).toThrow('could not be refreshed')
    // The post's page, the News list, Past news (#1817), their numbered pages and the CMS pages
    expect(next.revalidatePath).toHaveBeenCalledTimes(7)
    expect(expireTag.mock.calls).toEqual([['posts-sitemap']])
  })
})
