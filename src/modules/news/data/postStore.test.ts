import type { Payload } from 'payload'
import { describe, expect, it } from 'vitest'

import { toItemId, toStoredId } from '@/platform/payload/storedId'
import { bootPayload, NO_REVALIDATE, paragraph } from '@/platform/payload/testing/inMemoryPayload'

import { hoursAgo } from '../testing/contract/fixtures'
import { describePostStoreContract, type PostStoreHarness } from '../testing/postStoreContract'

/**
 * The Payload adapter against the News read port's contract, and its editor preview, on in-memory
 * SQLite. A draft is a post never published; a post taken back was published and then
 * unpublished; an unpublished edit is a newer draft of a published post. Authors are accounts, kept
 * from one seed to the next.
 */
async function payloadHarness(): Promise<PostStoreHarness> {
  const { payload }: { payload: Payload } = await bootPayload()
  // Loaded after Payload boots: the config reads its environment when it is imported
  const { posts: postStore } = (await import('./adapter')).newsAdapter
  const write = { overrideAccess: true, context: NO_REVALIDATE }

  const accounts = new Map<string, number>()
  /** The account of the author named `name`, made the first time it is asked for. */
  async function author(name: string): Promise<number> {
    const known = accounts.get(name)
    if (known !== undefined) return known
    const email = `author-${accounts.size + 1}@example.com`
    const data = { email, password: 'contract-test-password', name, role: 'editor' as const }
    const { id } = await payload.create({
      collection: 'users',
      data,
      disableVerificationEmail: true,
      overrideAccess: true,
    })
    accounts.set(name, id)
    return id
  }

  return {
    async seed({ posts, categories = [] }) {
      for (const collection of ['posts', 'categories'] as const) {
        await payload.delete({ collection, where: { id: { exists: true } }, ...write })
      }
      const categoryIds: Record<string, string> = {}
      for (const { key, title } of categories) {
        const { id } = await payload.create({ collection: 'categories', data: { title, slug: key }, ...write })
        categoryIds[key] = toItemId(id)
      }

      const postIds: Record<string, string> = {}
      for (const post of posts) {
        const authors = []
        for (const name of post.authors ?? []) authors.push(await author(name))
        const data = {
          title: post.slug,
          slug: post.slug,
          content: paragraph('News.'),
          publishedAt: post.publishedAt,
          // An editor's day, as the admin's day-only picker saves it: noon UTC (#1817)
          activeUntil: post.currentUntil ? `${post.currentUntil}T12:00:00.000Z` : null,
          authors,
          categories: (post.categories ?? []).flatMap((key) => toStoredId(categoryIds[key] ?? '') ?? []),
          _status: post.hidden === 'draft' ? ('draft' as const) : ('published' as const),
        }
        const { id } = await payload.create({ collection: 'posts', data, ...write })
        postIds[post.slug] = toItemId(id)
        // Publishing sets a missing date to now; content written straight to the database has none
        if (post.publishedAt === null) {
          await payload.db.updateOne({ collection: 'posts', id, data: { publishedAt: null } })
        }
        if (post.hidden === 'taken-back') {
          await payload.update({ collection: 'posts', id, data: { _status: 'draft' }, ...write })
        }
        // A later edit saved as a draft, not published
        if (post.unpublishedEdit) {
          const edit = { ...post.unpublishedEdit, _status: 'draft' as const }
          await payload.update({ collection: 'posts', id, data: edit, draft: true, ...write })
        }
      }

      // Related posts are set once every post exists: a post may name one stored after it
      for (const { slug, related } of posts) {
        if (!related?.length) continue
        const id = toStoredId(postIds[slug] ?? '')
        if (id === null) continue
        const relatedPosts = related.flatMap((other) => toStoredId(postIds[other] ?? '') ?? [])
        await payload.update({ collection: 'posts', id, data: { relatedPosts }, ...write })
      }

      return {
        store: postStore,
        postIds,
        categoryIds,
        async remove(slug) {
          await payload.delete({ collection: 'posts', where: { slug: { equals: slug } }, ...write })
        },
      }
    },
  }
}

describePostStoreContract('the Payload adapter', payloadHarness)

describe('the Payload adapter’s editor preview (#1876)', () => {
  it('reads the latest edit of a post, a draft too, and none at an unknown slug', async () => {
    await (await payloadHarness()).seed({
      posts: [
        { slug: 'edited', publishedAt: hoursAgo(1), unpublishedEdit: { title: 'Newer title' } },
        { slug: 'draft', publishedAt: hoursAgo(2), hidden: 'draft' },
      ],
    })
    const { posts, preview } = (await import('./adapter')).newsAdapter

    expect(await preview.getBySlug('edited')).toMatchObject({ title: 'Newer title' })
    expect(await posts.getBySlug('edited')).toMatchObject({ title: 'edited' })
    expect(await preview.getBySlug('draft')).toMatchObject({ slug: 'draft' })
    expect(await preview.getBySlug('no-such-post')).toBeNull()
  })
})
