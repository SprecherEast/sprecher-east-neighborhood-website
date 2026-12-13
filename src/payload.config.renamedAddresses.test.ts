import type { Payload } from 'payload'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { SLUG_MAX_LENGTH } from '@/platform/lib'
import { bootPayload, paragraph } from '@/platform/payload/testing/inMemoryPayload'

/**
 * A published page, post or event keeps its old addresses working (#838), through the real
 * config: the item's hook announces, and site's listener saves redirects to the item itself, in
 * the same request, on in-memory SQLite. An address belongs to the item published at it.
 */

// A save refreshes the site's pages, which needs Next.js; here it only records the call
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))

let payload: Payload

beforeAll(async () => {
  ;({ payload } = await bootPayload())
}, 60_000)

const publishPost = async (slug: string) =>
  (
    await payload.create({
      collection: 'posts',
      data: { title: `Post ${slug}`, slug, content: paragraph('Join us.'), _status: 'published' },
      overrideAccess: true,
    })
  ).id

const rename = (id: number, slug: string) =>
  payload.update({
    collection: 'posts',
    id,
    data: { slug, _status: 'published' },
    overrideAccess: true,
  })

/** The redirects that start at one of `addresses`, as [from, collection, item id]. */
const redirectsFrom = async (...addresses: string[]) =>
  (
    await payload.find({
      collection: 'redirects',
      where: { from: { in: addresses } },
      limit: 0,
      depth: 0,
      sort: 'id',
    })
  ).docs.map(({ from, to }) => [from, to?.type, to?.reference?.relationTo, to?.reference?.value])

describe('renaming a published post', () => {
  it('sends every earlier address to the post, and removes the one it returns to', async () => {
    const post = await publishPost('one')
    const at = ['/posts/one', '/posts/two', '/posts/three']

    await rename(post, 'two')
    expect(await redirectsFrom(...at)).toEqual([['/posts/one', 'reference', 'posts', post]])

    await rename(post, 'three')
    expect(await redirectsFrom(...at)).toEqual([
      ['/posts/one', 'reference', 'posts', post],
      ['/posts/two', 'reference', 'posts', post],
    ])

    await rename(post, 'one')
    expect(await redirectsFrom(...at)).toEqual([
      ['/posts/two', 'reference', 'posts', post],
      ['/posts/three', 'reference', 'posts', post],
    ])
  })

  it('swaps two posts through a spare slug without a loop', async () => {
    const a = await publishPost('swap-a')
    const b = await publishPost('swap-b')

    await rename(a, 'swap-spare')
    await rename(b, 'swap-a')
    await rename(a, 'swap-b')

    expect(await redirectsFrom('/posts/swap-a', '/posts/swap-b', '/posts/swap-spare')).toEqual([
      ['/posts/swap-spare', 'reference', 'posts', a],
    ])
  })

  it('gives a freed slug to the new post published at it', async () => {
    const c = await publishPost('freed')
    await rename(c, 'freed-2')
    expect(await redirectsFrom('/posts/freed')).toEqual([['/posts/freed', 'reference', 'posts', c]])

    await publishPost('freed')

    expect(await redirectsFrom('/posts/freed')).toEqual([])
  })

  it('remembers a rename made in Admin: an autosaved slug, then Publish', async () => {
    const post = await publishPost('admin-one')

    await payload.update({
      collection: 'posts',
      id: post,
      data: { slug: 'admin-two' },
      draft: true,
      autosave: true,
      overrideAccess: true,
    })
    expect(await redirectsFrom('/posts/admin-one')).toEqual([])

    const published = await payload.update({
      collection: 'posts',
      id: post,
      data: { _status: 'published' },
      overrideAccess: true,
    })

    expect(published.slug).toBe('admin-two')
    expect(await redirectsFrom('/posts/admin-one')).toEqual([
      ['/posts/admin-one', 'reference', 'posts', post],
    ])
  })
})

describe('a custom redirect an admin set at the address an item leaves', () => {
  it('stays, and the rename adds nothing over it', async () => {
    const post = await publishPost('leave')
    const custom = await payload.create({
      collection: 'redirects',
      data: { from: '/posts/leave', to: { type: 'custom', url: 'https://example.org/x' } },
      overrideAccess: true,
    })

    await rename(post, 'arrive')

    const [kept] = (
      await payload.find({
        collection: 'redirects',
        where: { from: { equals: '/posts/leave' } },
        depth: 0,
        limit: 0,
      })
    ).docs
    expect(kept).toMatchObject({
      id: custom.id,
      to: { type: 'custom', url: 'https://example.org/x' },
    })
  })
})

describe('a slug saved on an existing item', () => {
  it('refuses a slug longer than the limit, and stores no redirect', async () => {
    const post = await publishPost('short-one')
    const before = (await payload.count({ collection: 'redirects' })).totalDocs

    await expect(rename(post, 'a'.repeat(SLUG_MAX_LENGTH + 1))).rejects.toThrow(/slug/i)
    await expect(rename(post, 'a'.repeat(SLUG_MAX_LENGTH))).resolves.toBeDefined()
    expect((await payload.count({ collection: 'redirects' })).totalDocs).toBe(before + 1)
  })

  const UNSAFE = ['/x', '\\x', '../x', '//x']

  it.each(UNSAFE)(
    'refuses %j for a page, a post and an event, and stores no redirect',
    async (slug) => {
      const page = await payload.create({
        collection: 'pages',
        data: {
          title: 'About',
          slug: `about-${UNSAFE.indexOf(slug)}`,
          hero: { type: 'none' },
          layout: [{ blockType: 'cta' }],
          _status: 'published',
        },
        overrideAccess: true,
      })
      const post = await publishPost(`safe-${UNSAFE.indexOf(slug)}`)
      const event = await payload.create({
        collection: 'events',
        data: {
          title: 'Potluck',
          slug: `potluck-${UNSAFE.indexOf(slug)}`,
          date: '2026-12-20',
          _status: 'published',
        },
        overrideAccess: true,
      })

      const before = (await payload.count({ collection: 'redirects' })).totalDocs

      for (const [collection, id] of [
        ['pages', page.id],
        ['posts', post],
        ['events', event.id],
      ] as const) {
        await expect(
          payload.update({
            collection,
            id,
            data: { slug, _status: 'published' },
            overrideAccess: true,
          }),
        ).rejects.toThrow(/slug/i)
      }
      expect((await payload.count({ collection: 'redirects' })).totalDocs).toBe(before)
    },
  )
})
