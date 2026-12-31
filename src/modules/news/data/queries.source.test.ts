import type { Payload } from 'payload'
import { beforeAll, describe, expect, it } from 'vitest'

import { bootPayload, NO_REVALIDATE, paragraph } from '@/platform/payload/testing/inMemoryPayload'

import { NEWS_LIST, TODAY } from '../testing/contract/fixtures'
import type { PostStore } from '../domain/ports'

/**
 * A published post's source (#483) reaches the post page, the news listing and the related posts
 * it links to, as stored. Payload runs on in-memory SQLite.
 */

let payload: Payload
let posts: PostStore

const legistar = 'https://madison.legistar.com/Calendar.aspx'

const createPost = (slug: string, data: Record<string, unknown> = {}) =>
  payload.create({
    collection: 'posts',
    data: {
      title: slug,
      slug,
      content: paragraph('News.'),
      publishedAt: '2026-10-01T12:00:00.000Z',
      _status: 'published',
      ...data,
    },
    overrideAccess: true,
    context: NO_REVALIDATE,
  })

beforeAll(async () => {
  ;({ payload } = await bootPayload())
  posts = (await import('./adapter')).newsAdapter.posts

  const sourced = await createPost('council-recap', {
    sourceName: 'City of Madison',
    sourceUrl: legistar,
  })
  const own = await createPost('own-news')
  // Related posts are set after creating: their filter leaves out the post's own id
  await payload.update({
    collection: 'posts',
    id: own.id,
    data: { relatedPosts: [sourced.id] },
    overrideAccess: true,
    context: NO_REVALIDATE,
  })
}, 60_000)

const expected = { name: 'City of Madison', url: legistar }

describe('the post source in queries (#483)', () => {
  it('reaches the post page', async () => {
    const post = await posts.getBySlug('council-recap')
    expect(post?.source).toEqual(expected)
  })

  it('reaches the cards of the news listing, and only the post that has one', async () => {
    const { items } = await posts.findPage({ ...NEWS_LIST, page: 1, limit: 12 })
    const sources = Object.fromEntries(items.map((item) => [item.slug, item.source]))
    expect(sources).toEqual({ 'council-recap': expected, 'own-news': null })
  })

  it('reaches the latest posts an archive block lists', async () => {
    const docs = await posts.findLatest({ today: TODAY, limit: 5 })
    expect(docs.find((doc) => doc.slug === 'council-recap')?.source).toEqual(expected)
  })

  it('reaches a related post’s card, loaded through the posts’ default fields', async () => {
    const post = await posts.getBySlug('own-news')
    expect(post?.relatedPosts.map((related) => related.source)).toEqual([expected])
  })
})

describe('ids in queries (#1826)', () => {
  it('gives every post, category and related post the store’s id as opaque text', async () => {
    const post = await posts.getBySlug('own-news')
    expect(typeof post?.id).toBe('string')
    expect(post?.relatedPosts.map(({ id, slug }) => [typeof id, slug])).toEqual([
      ['string', 'council-recap'],
    ])
  })

  it('leaves out the posts it is given, and nothing for an id that names no stored post', async () => {
    const own = await posts.getBySlug('own-news')
    if (!own) throw new Error('own-news should be published')
    const slugs = async (excludeIds: string[]) =>
      (await posts.findLatest({ today: TODAY, limit: 5, excludeIds })).map(({ slug }) => slug).sort()

    expect(await slugs([own.id])).toEqual(['council-recap'])
    expect(await slugs(['not-an-id'])).toEqual(['council-recap', 'own-news'])
  })
})
