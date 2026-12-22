// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The site module is replaced: this tests the page's wiring, not the module
const site = vi.hoisted(() => ({
  getPageBySlug: vi.fn(),
  listPageSlugs: vi.fn(),
  redirects: vi.fn(),
  hero: vi.fn(),
  blocks: vi.fn(),
  backdrop: vi.fn(),
}))
vi.mock('next/headers', () => ({ draftMode: async () => ({ isEnabled: false }) }))
vi.mock('@/modules/site/server', () => ({
  getPageBySlug: site.getPageBySlug,
  listPageSlugs: site.listPageSlugs,
  PageHero: (props: unknown) => {
    site.hero(props)
    return null
  },
  toSiteHero: (hero: { type: string }) => ({ mapped: hero.type }),
  RenderBlocks: (props: unknown) => {
    site.blocks(props)
    return <div data-testid="blocks" />
  },
}))
// The backdrop is tested on its own (PageBackdrop.test.tsx): here, what the page hands it
vi.mock('@/platform/ui/PageBackdrop', () => ({
  PageBackdrop: ({
    image,
    firstScreen,
    children,
  }: {
    image: unknown
    firstScreen?: boolean
    children: React.ReactNode
  }) => {
    site.backdrop(image, firstScreen)
    return <>{children}</>
  },
}))
vi.mock('../redirects', () => ({
  PayloadRedirects: (props: unknown) => {
    site.redirects(props)
    return null
  },
}))
vi.mock('./pageBlocks', () => ({ pageBlocks: { marker: 'the block registry' } }))
import { homeStatic } from '@/endpoints/seed/home-static'

import Page, { generateStaticParams } from './page'

afterEach(cleanup)
beforeEach(() => vi.clearAllMocks())

const params = (slug?: string) => ({ params: Promise.resolve(slug ? { slug } : {}) })

describe('/[slug]', () => {
  it('draws the page’s hero, then its blocks with the block registry', async () => {
    const hero = { variant: 'low', body: { root: {} } }
    const layout = [{ blockType: 'content', id: 'b1' }]
    site.getPageBySlug.mockResolvedValue({ slug: 'about', hero, layout })

    render(await Page(params('about')))

    expect(site.getPageBySlug).toHaveBeenCalledWith('about')
    expect(site.hero).toHaveBeenCalledWith(hero)
    expect(site.blocks).toHaveBeenCalledWith({
      blocks: layout,
      components: { marker: 'the block registry' },
    })
    expect(site.redirects).toHaveBeenCalledWith({ disableNotFound: true, url: '/about' })
  })

  it('shows the home page at the root, and the starter home page before the seed', async () => {
    site.getPageBySlug.mockResolvedValue(null)

    render(await Page(params()))

    expect(site.getPageBySlug).toHaveBeenCalledWith('home')
    // Its stored hero goes through site's mapper, as a stored page's does
    expect(site.hero).toHaveBeenCalledWith({ mapped: homeStatic.hero.type })
    expect(site.blocks).toHaveBeenCalledWith(expect.objectContaining({ blocks: homeStatic.layout }))
  })

  it('follows a redirect, or answers 404, when there is no such page', async () => {
    site.getPageBySlug.mockResolvedValue(null)

    render(await Page(params('gone')))

    expect(site.redirects).toHaveBeenCalledExactlyOnceWith({ url: '/gone' })
    expect(site.blocks).not.toHaveBeenCalled()
  })

  // #777: the page's stored photo reaches the component that draws it behind the hero and blocks
  it('hands the page’s backdrop photo to the backdrop, and its content is drawn inside', async () => {
    const backdrop = { url: '/api/media/file/dusk.jpg', alt: 'Dusk', width: 1920, height: 983 }
    site.getPageBySlug.mockResolvedValue({
      slug: 'get-involved',
      hero: { variant: 'low', body: { root: {} } },
      layout: [],
      backdrop,
    })

    render(await Page(params('get-involved')))

    expect(site.backdrop).toHaveBeenCalledExactlyOnceWith(backdrop, true)
    expect(site.hero).toHaveBeenCalled()
    expect(site.blocks).toHaveBeenCalled()
  })

  it('hands the backdrop none when the page has no photo, as the starter home page does', async () => {
    site.getPageBySlug.mockResolvedValue({ slug: 'about', hero: null, layout: [], backdrop: null })
    render(await Page(params('about')))
    expect(site.backdrop).toHaveBeenLastCalledWith(null, true)

    site.getPageBySlug.mockResolvedValue(null)
    render(await Page(params()))
    expect(site.backdrop).toHaveBeenLastCalledWith(null, expect.any(Boolean))
  })

  // One early picture per page (#2036, #794): a hero that draws its own photo is the first screen's
  // picture, so the backdrop behind it waits; without one, the backdrop is the first picture
  it('loads the backdrop first only when the hero draws no photo of its own', async () => {
    const backdrop = { url: '/api/media/file/dusk.jpg', alt: 'Dusk', width: 1920, height: 983 }
    const image = { url: '/api/media/file/pond.jpg', alt: 'Pond', width: 1600, height: 900 }
    for (const [hero, firstScreen] of [
      [{ variant: 'high', image, links: [] }, false],
      [{ variant: 'medium', image, links: [] }, false],
      [{ variant: 'high', links: [] }, true],
      [{ variant: 'low', body: { root: {} } }, true],
      [null, true],
    ] as const) {
      site.getPageBySlug.mockResolvedValue({ slug: 'get-involved', hero, layout: [], backdrop })
      render(await Page(params('get-involved')))
      expect(site.backdrop, JSON.stringify(hero)).toHaveBeenLastCalledWith(backdrop, firstScreen)
      cleanup()
    }
  })

  // #1304: the home hero's photo runs on under the first section and fades; the sections sit above it
  it('draws the blocks above the hero, whose photo runs on under the first of them', async () => {
    site.getPageBySlug.mockResolvedValue({ slug: 'home', hero: null, layout: [] })

    render(await Page(params()))

    const wrapper = screen.getByTestId('blocks').parentElement
    expect(wrapper?.className).toContain('relative')
    expect(wrapper?.className).toContain('z-10')
  })

  it('draws no hero when the page has none', async () => {
    site.getPageBySlug.mockResolvedValue({ slug: 'about', hero: null, layout: [] })

    render(await Page(params('about')))

    expect(site.hero).not.toHaveBeenCalled()
  })
})

describe('generateStaticParams', () => {
  it('builds every published page except home, which is the root', async () => {
    site.listPageSlugs.mockResolvedValue([
      { slug: 'home', updatedAt: '' },
      { slug: 'about', updatedAt: '' },
    ])

    expect(await generateStaticParams()).toEqual([{ slug: 'about' }])
  })

  it('builds none, instead of failing the build, when the database is unreachable', async () => {
    site.listPageSlugs.mockRejectedValue(new Error('no database'))
    vi.spyOn(console, 'error').mockImplementation(() => {})

    expect(await generateStaticParams()).toEqual([])
  })
})
