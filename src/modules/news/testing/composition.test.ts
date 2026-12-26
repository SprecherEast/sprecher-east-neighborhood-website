import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ArchiveRequest } from '../domain/archive'
import type { TopIssuesBlockProps } from '../domain/topIssues'
import { fakePost } from './inMemoryPostStore'

/**
 * The composition root (#1876): `server.ts` binds the use cases to the adapter under the names the
 * pages import, with today in the site timezone read from the clock (#1817), turns a stored archive
 * block into the use case's request, and in draft mode reads a post from the editor's preview
 * instead of what a visitor may see. Search and "top issues" come through the adapter too (#1877).
 */

const draft = vi.hoisted(() => ({ isEnabled: false }))
vi.mock('next/headers', () => ({ draftMode: async () => draft }))

const REQUEST: ArchiveRequest = { source: 'latest', limit: null, categoryIds: [] }
const TOP_ISSUES: TopIssuesBlockProps = {
  heading: 'Top issues right now',
  reviewedAt: null,
  items: [{ title: 'Leaf pickup', summary: null, link: { href: '/posts/leaf', external: false } }],
}

vi.mock('../data/adapter', async () => {
  const { fakePost, inMemoryPostStore } = await import('./inMemoryPostStore')
  const { hoursAgo } = await import('./contract/fixtures')
  const posts = inMemoryPostStore([
    ...[1, 2, 3, 4].map((hours) =>
      fakePost({ id: String(hours), slug: `post-${hours}`, publishedAt: hoursAgo(hours) }),
    ),
    // Current through Dec 8, 2026 in the site's time zone (#1817)
    fakePost({
      id: '5',
      slug: 'leaf-pickup',
      publishedAt: hoursAgo(5),
      currentUntil: '2026-12-08',
    }),
  ])
  const preview = inMemoryPostStore([fakePost({ id: '9', slug: 'post-1', title: 'Latest draft' })])
  const { fakeSearchEntry, inMemorySearchIndex } = await import('./inMemorySearchIndex')
  // 15 entries, more than the search page shows
  const search = inMemorySearchIndex(
    [...Array(15).keys()].map((n) =>
      fakeSearchEntry({ id: String(n + 1), slug: `entry-${n + 1}` }),
    ),
  )
  const toTopIssues = (block: { heading: string }) => (block.heading ? TOP_ISSUES : null)
  return { newsAdapter: { posts, preview, search, toArchiveRequest: () => REQUEST, toTopIssues } }
})

const {
  findArchivePosts,
  findPostAddress,
  findPostPage,
  findRecentPosts,
  findSearchResults,
  getPostBySlug,
  hasPastNews,
  listPostPageNumbers,
  listPostSlugs,
  numberedNewsListRoute,
  postPageParams,
  toTopIssuesBlockProps,
} = await import('../server')

const slugs = (items: readonly { slug: string }[]) => items.map(({ slug }) => slug)

beforeEach(() => {
  draft.isEnabled = false
  // 11:30 PM on Dec 8 in Madison, already Dec 9 in UTC: the leaf pickup post is still current
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-09T05:30:00.000Z'))
})

afterEach(() => vi.useRealTimers())

const ALL = ['post-1', 'post-2', 'post-3', 'post-4', 'leaf-pickup']

describe('the News composition root (#1876)', () => {
  it('binds the listing, its page numbers and the sitemap to the store', async () => {
    expect(slugs((await findPostPage('current', 1)).items)).toEqual(ALL)
    expect(await listPostPageNumbers('current')).toEqual([1])
    expect(await postPageParams('current')).toEqual([{ pageNumber: '1' }])
    expect(slugs(await listPostSlugs()).sort()).toEqual([...ALL].sort())
  })

  it('reads the shelves on today in the site’s time zone (#1817)', async () => {
    expect(slugs((await findPostPage('past', 1)).items)).toEqual([])
    expect(await hasPastNews()).toBe(false)
    expect(await listPostPageNumbers('past')).toEqual([])

    // Five minutes later it is Dec 9 in Madison, and the post is Past news
    vi.setSystemTime(new Date('2026-12-09T06:05:00.000Z'))
    expect(slugs((await findPostPage('past', 1)).items)).toEqual(['leaf-pickup'])
    expect(slugs((await findPostPage('current', 1)).items)).not.toContain('leaf-pickup')
    expect(await hasPastNews()).toBe(true)
    expect(slugs(await findArchivePosts({ populateBy: 'collection' }))).not.toContain('leaf-pickup')
  })

  it('defines both shelves’ numbered pages once: title, static params, page 1 included', async () => {
    const params = (pageNumber: string) => ({ params: Promise.resolve({ pageNumber }) })
    const news = numberedNewsListRoute('current')
    const past = numberedNewsListRoute('past')

    // Page 1 names its number in the tab, as every numbered page does
    expect(await news.generateMetadata(params('1'))).toEqual({ title: 'News & Updates — Page 1' })
    expect(await past.generateMetadata(params('2'))).toEqual({ title: 'Past News — Page 2' })
    expect(await news.generateStaticParams()).toEqual([{ pageNumber: '1' }])
    expect(await past.generateStaticParams()).toEqual([])
  })

  it('lists an archive block’s posts from the request its stored block makes', async () => {
    expect(slugs(await findArchivePosts({ populateBy: 'collection' }))).toEqual([
      'post-1',
      'post-2',
      'post-3',
    ])
  })

  it('lists "You may also like" from the store, leaving out the post and its sidebar', async () => {
    const post = { id: '1', relatedPosts: [fakePost({ id: '3', slug: 'post-3' })] }

    expect(slugs(await findRecentPosts(post))).toEqual(['post-2', 'post-4', 'leaf-pickup'])
  })

  it('shows a visitor the published post, with its page’s address', async () => {
    expect(await getPostBySlug('post-1')).toMatchObject({ title: 'post-1', href: '/posts/post-1' })
  })

  it('shows an editor in draft mode the latest draft', async () => {
    draft.isEnabled = true

    expect(await getPostBySlug('post-1')).toMatchObject({ title: 'Latest draft' })
  })

  it('gives the address of a post by its id, and none for an id no post has (#1919)', async () => {
    expect(await findPostAddress('2')).toBe('/posts/post-2')
    expect(await findPostAddress('99')).toBeNull()
  })

  it('binds search to the index, the first 12 results (#1877)', async () => {
    const results = await findSearchResults('')

    expect(results).toHaveLength(12)
    expect(slugs(results)[0]).toBe('entry-15')
    expect(slugs(await findSearchResults('entry-3'))).toEqual(['entry-3'])
  })

  it('draws "top issues" with the adapter’s translator, under the same name (#1877)', () => {
    const stored = { id: 'b1', heading: 'Top issues right now', reviewedAt: null, items: [] }

    expect(toTopIssuesBlockProps(stored)).toBe(TOP_ISSUES)
    expect(toTopIssuesBlockProps({ ...stored, heading: '' })).toBeNull()
  })
})
