import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { ArchiveRequest } from '../domain/archive'
import { fakePost } from './inMemoryPostStore'

/**
 * The composition root (#1876): `server.ts` binds the use cases to the adapter under the names the
 * pages import, turns a stored archive block into the use case's request, and in draft mode reads a
 * post from the editor's preview instead of what a visitor may see.
 */

const draft = vi.hoisted(() => ({ isEnabled: false }))
vi.mock('next/headers', () => ({ draftMode: async () => draft }))

const REQUEST: ArchiveRequest = { source: 'latest', limit: null, categoryIds: [] }

vi.mock('../data/adapter', async () => {
  const { fakePost, inMemoryPostStore } = await import('./inMemoryPostStore')
  const { hoursAgo } = await import('./contract/fixtures')
  const posts = inMemoryPostStore(
    [1, 2, 3, 4].map((hours) =>
      fakePost({ id: String(hours), slug: `post-${hours}`, publishedAt: hoursAgo(hours) }),
    ),
  )
  const preview = inMemoryPostStore([fakePost({ id: '9', slug: 'post-1', title: 'Latest draft' })])
  return { newsAdapter: { posts, preview, toArchiveRequest: () => REQUEST } }
})

const {
  findArchivePosts,
  findPostAddress,
  findPostPage,
  findRecentPosts,
  getPostBySlug,
  listPostPageNumbers,
  listPostSlugs,
} = await import('../server')

const slugs = (items: readonly { slug: string }[]) => items.map(({ slug }) => slug)

beforeEach(() => {
  draft.isEnabled = false
})

describe('the News composition root (#1876)', () => {
  it('binds the listing, its page numbers and the sitemap to the store', async () => {
    expect(slugs((await findPostPage(1)).items)).toEqual(['post-1', 'post-2', 'post-3', 'post-4'])
    expect(await listPostPageNumbers()).toEqual([1])
    expect(slugs(await listPostSlugs()).sort()).toEqual(['post-1', 'post-2', 'post-3', 'post-4'])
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

    expect(slugs(await findRecentPosts(post))).toEqual(['post-2', 'post-4'])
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
})
