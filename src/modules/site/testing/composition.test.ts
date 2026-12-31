import { isValidElement, type ReactElement } from 'react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import type * as platformService from '@/platform/service/next'

/**
 * The Site pages composition root (#1915, #1916): in draft mode it reads the editor's preview,
 * otherwise the visitor's store, and one request reads a page once (the page and its metadata share
 * it). The header and footer are read through the navigation store, each cached until an editor
 * saves it, and drawn from plain props. A redirect is followed through the redirect store, each
 * look-up cached under the tag that expires it (#1917). The adapter is the in-memory fake: `about`
 * is published with a newer draft, `soon` was never published, and a redirect leads to `about`.
 */

const state = vi.hoisted(() => ({
  draft: false,
  reads: [] as string[],
  cached: [] as { keys: string[]; options: unknown }[],
}))
vi.mock('next/headers', () => ({ draftMode: async () => ({ isEnabled: state.draft }) }))
// The data cache records how each read is cached, and calls through
vi.mock('next/cache', () => ({
  unstable_cache: (read: () => unknown, keys: string[], options: unknown) => {
    state.cached.push({ keys, options })
    return read
  },
}))

vi.mock('@/platform/service/next', async (importOriginal) => ({
  ...(await importOriginal<typeof platformService>()),
  // Outside a request, React's `cache` calls through; here one module load is one request
  oncePerRequest: <A extends string[], R>(fn: (...args: A) => R) => {
    const seen = new Map<string, R>()
    return (...args: A) => {
      const key = args.join('\n')
      if (!seen.has(key)) seen.set(key, fn(...args))
      return seen.get(key) as R
    }
  },
}))

vi.mock('../data/adapter', async () => {
  const { fakePage, inMemoryPageStores } = await import('./inMemoryPageStore')
  const { inMemoryNavigationStore } = await import('./inMemoryNavigationStore')
  const { inMemoryRedirectStores } = await import('./inMemoryRedirectStore')
  const { OLD_TO_ABOUT } = await import('./redirectFixtures')
  const { redirects, itemAddresses } = inMemoryRedirectStores({
    // Beside the About page's, a redirect to a post and one to an event, whose owners give addresses
    redirects: [
      ...(OLD_TO_ABOUT.redirects ?? []),
      { from: '/old-post', to: { kind: 'item', item: { type: 'post', id: '7' } } },
      { from: '/old-event', to: { kind: 'item', item: { type: 'event', id: '8' } } },
    ],
    items: OLD_TO_ABOUT.items,
  })
  const about = fakePage({ slug: 'about', title: 'About us' })
  const { pages, preview } = inMemoryPageStores([
    { published: about, draft: { ...about, title: 'About us, rewritten' } },
    { published: null, draft: fakePage({ slug: 'soon', title: 'Coming soon' }) },
  ])
  const counted = (store: string, read: typeof pages.getBySlug) => async (slug: string) => {
    state.reads.push(`${store} ${slug}`)
    return read(slug)
  }
  return {
    sitePagesAdapter: {
      pages: { ...pages, getBySlug: counted('pages', pages.getBySlug) },
      preview: { getBySlug: counted('preview', preview.getBySlug) },
      navigation: inMemoryNavigationStore({
        header: [{ label: 'Events', href: '/events' }],
        footer: {
          links: [{ label: 'Map', href: '/map' }],
          forumAddress: 'https://forum.example.org',
        },
      }),
      redirects,
      pageAddresses: { addressOf: (id: string) => itemAddresses.addressOf({ type: 'page', id }) },
      toHero: () => ({ variant: 'low', body: 'starter' }),
    },
  }
})

// The first load compiles the module graph, which takes seconds; each test then loads it afresh
beforeAll(async () => {
  await import('../server')
}, 60_000)

afterEach(() => {
  vi.resetModules()
  state.draft = false
  state.reads = []
  state.cached = []
})

describe('the Site pages composition root', () => {
  it('gives a visitor the published page, and no page that was never published', async () => {
    const { getPageBySlug } = await import('../server')

    expect(await getPageBySlug('about')).toMatchObject({ title: 'About us' })
    expect(await getPageBySlug('soon')).toBeNull()
    expect(state.reads).toEqual(['pages about', 'pages soon'])
  })

  it('gives the editor in draft mode the latest edit, drafts included', async () => {
    state.draft = true
    const { getPageBySlug } = await import('../server')

    expect(await getPageBySlug('about')).toMatchObject({ title: 'About us, rewritten' })
    expect(await getPageBySlug('soon')).toMatchObject({ title: 'Coming soon' })
    expect(state.reads).toEqual(['preview about', 'preview soon'])
  })

  it('reads a page once per request, however often the page and its metadata ask', async () => {
    const { getPageBySlug } = await import('../server')

    await getPageBySlug('about')
    await getPageBySlug('about')
    expect(state.reads).toEqual(['pages about'])
  })

  it('lists only published pages, and maps the starter hero with the adapter', async () => {
    const { listPageSlugs, toSiteHero } = await import('../server')

    expect((await listPageSlugs()).map(({ slug }) => slug)).toEqual(['about'])
    expect(toSiteHero({ type: 'lowImpact' })).toEqual({ variant: 'low', body: 'starter' })
  })

  it('caches the header and footer each under the tag saving it expires, with keys of their own', async () => {
    await import('../server')

    // New key parts: the cached value is the store's, so an entry of the old shape is never read
    expect(state.cached).toContainEqual({
      keys: ['header-links'],
      options: { tags: ['global_header'] },
    })
    expect(state.cached).toContainEqual({
      keys: ['footer-content'],
      options: { tags: ['global_footer'] },
    })
  })

  it('draws the header bar from the store’s links, with the account slots it is given', async () => {
    const { SiteHeader } = await import('../server')
    // From the same module load as the server's, so the two are one component
    const { SiteHeaderBar } = await import('../ui/SiteHeaderBar.client')

    const header: ReactElement = await SiteHeader({
      accountMenu: 'bar',
      mobileAccountMenu: 'drawer',
    })
    expect(isValidElement(header) && header.type).toBe(SiteHeaderBar)
    expect(header.props).toEqual({
      links: [{ href: '/events', label: 'Events', external: false }],
      accountMenu: 'bar',
      mobileAccountMenu: 'drawer',
    })
  })

  it('draws the footer from the store’s links and forum address', async () => {
    const { SiteFooter } = await import('../server')
    const { SiteFooter: FooterView } = await import('../ui/SiteFooter')

    const footer: ReactElement = await SiteFooter()
    expect(isValidElement(footer) && footer.type).toBe(FooterView)
    expect(footer.props).toEqual({
      links: [{ href: '/map', label: 'Map', external: false }],
      forumAddress: 'https://forum.example.org',
    })
  })

  it('gives the forum link from the footer’s forum address', async () => {
    const { getForumUrl } = await import('../server')

    expect(await getForumUrl()).toBe('https://forum.example.org/')
  })

  it('follows a redirect through the store, each look-up cached under the tag that expires it', async () => {
    const { createRedirects } = await import('../server')
    const { PayloadRedirects: RedirectView } = await import('../ui/PayloadRedirects')
    const { ABOUT_ADDRESS, ABOUT_PAGE, OLD_ADDRESS } = await import('./redirectFixtures')
    const PayloadRedirects = createRedirects({
      post: async (id) => (id === '7' ? '/posts/park-cleanup' : null),
      event: async () => null,
    })

    const followed: ReactElement = await PayloadRedirects({ url: OLD_ADDRESS })
    expect(isValidElement(followed) && followed.type).toBe(RedirectView)
    expect(followed.props).toEqual({ target: ABOUT_ADDRESS, disableNotFound: undefined })

    const none: ReactElement = await PayloadRedirects({ url: ABOUT_ADDRESS, disableNotFound: true })
    expect(none.props).toEqual({ target: null, disableNotFound: true })

    // The tags the hooks expire, unchanged; new key parts, as the cached values changed shape
    expect(state.cached).toContainEqual({
      keys: ['redirect-destination'],
      options: { tags: ['redirects'], revalidate: 600 },
    })
    expect(state.cached).toContainEqual({
      keys: ['item-address', ABOUT_PAGE.type, ABOUT_PAGE.id],
      options: { tags: [`pages_${ABOUT_PAGE.id}`], revalidate: 600 },
    })
  })

  it('asks the owner of a post or an event for its address, and sends the visitor nowhere when it has none', async () => {
    const { createRedirects } = await import('../server')
    const PayloadRedirects = createRedirects({
      post: async (id) => (id === '7' ? '/posts/park-cleanup' : null),
      event: async () => null,
    })

    const toPost: ReactElement = await PayloadRedirects({ url: '/old-post' })
    expect(toPost.props).toEqual({ target: '/posts/park-cleanup', disableNotFound: undefined })

    // An event its owner gives no address for (a draft, say) is not shown through a redirect
    const toEvent: ReactElement = await PayloadRedirects({ url: '/old-event' })
    expect(toEvent.props).toEqual({ target: null, disableNotFound: undefined })
    expect(state.cached).toContainEqual({
      keys: ['item-address', 'post', '7'],
      options: { tags: ['posts_7'], revalidate: 600 },
    })
  })
})
