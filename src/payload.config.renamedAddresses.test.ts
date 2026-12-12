import type { Payload } from 'payload'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { bootPayload, paragraph } from '@/platform/payload/testing/inMemoryPayload'

/**
 * Renaming a published post keeps its old addresses working (#838), through the real config: the
 * post's hook announces, and site's listener saves redirects to the post itself, in the same
 * request, on in-memory SQLite.
 */

// A save refreshes the site's pages, which needs Next.js; here it only records the call
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))

let payload: Payload
let postId: number

beforeAll(async () => {
  ;({ payload } = await bootPayload())
  const post = await payload.create({
    collection: 'posts',
    data: { title: 'Potluck', slug: 'one', content: paragraph('Join us.'), _status: 'published' },
    overrideAccess: true,
  })
  postId = post.id
}, 60_000)

const rename = (slug: string) =>
  payload.update({
    collection: 'posts',
    id: postId,
    data: { slug, _status: 'published' },
    overrideAccess: true,
  })

const redirects = async () =>
  (await payload.find({ collection: 'redirects', limit: 0, depth: 0, sort: 'id' })).docs.map(
    ({ from, to }) => [from, to?.type, to?.reference?.relationTo, to?.reference?.value],
  )

describe('renaming a published post', () => {
  it('sends every earlier address to the post, and removes the one it returns to', async () => {
    await rename('two')
    expect(await redirects()).toEqual([['/posts/one', 'reference', 'posts', postId]])

    await rename('three')
    expect(await redirects()).toEqual([
      ['/posts/one', 'reference', 'posts', postId],
      ['/posts/two', 'reference', 'posts', postId],
    ])

    await rename('one')
    expect(await redirects()).toEqual([
      ['/posts/two', 'reference', 'posts', postId],
      ['/posts/three', 'reference', 'posts', postId],
    ])
  })
})
