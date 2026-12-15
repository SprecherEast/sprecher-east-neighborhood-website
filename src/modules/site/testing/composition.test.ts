import { afterEach, describe, expect, it, vi } from 'vitest'

import type * as platformService from '@/platform/service/next'

/**
 * The Site pages composition root (#1915): in draft mode it reads the editor's preview, otherwise
 * the visitor's store, and one request reads a page once (the page and its metadata share it). The
 * adapter is the in-memory fake: `about` is published with a newer draft, `soon` was never published.
 */

const state = vi.hoisted(() => ({ draft: false, reads: [] as string[] }))
vi.mock('next/headers', () => ({ draftMode: async () => ({ isEnabled: state.draft }) }))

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
      toHero: () => ({ variant: 'low', body: 'starter' }),
    },
  }
})

afterEach(() => {
  vi.resetModules()
  state.draft = false
  state.reads = []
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
})
