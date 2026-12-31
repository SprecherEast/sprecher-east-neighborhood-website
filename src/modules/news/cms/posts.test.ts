import { describe, expect, it, vi } from 'vitest'

import { announcementsOf, NOWHERE } from '@/platform/payload/testing/announcements'

import { inMemoryAuthorNames } from '../testing/inMemoryAuthorNames'
import { createPosts } from './posts'

/** No account exists: these tests don't read authors. */
const authorNames = () => inMemoryAuthorNames([])

// The adapter at the app edge turns these into the post's page, the listings and the sitemap (#1765)
describe('createPosts', () => {
  it('announces a published save, a take-back and a delete as a post, by slug', () => {
    const post = { area: 'news', type: 'post' }

    expect(
      announcementsOf((contentChanged) => createPosts({ contentChanged, authorNames })),
    ).toEqual({
      published: [{ ...post, id: 'potluck', itemId: '7' }],
      renamed: [{ ...post, id: 'potluck', previousId: 'old-potluck', itemId: '7' }],
      takenBack: [{ ...post, id: 'potluck' }],
      draft: [],
      seed: [],
      deleted: [{ ...post, id: 'potluck' }],
    })
  })
})

describe('"Current until" (#1817)', () => {
  const posts = createPosts({ contentChanged: NOWHERE, authorNames })
  const field = posts.fields.find((f) => 'name' in f && f.name === 'activeUntil')

  it('is an optional day in the sidebar, empty by default, that says the post is kept', () => {
    expect(field).toMatchObject({
      type: 'date',
      label: 'Current until',
      admin: { position: 'sidebar', date: { pickerAppearance: 'dayOnly' } },
    })
    expect(field).not.toHaveProperty('required')
    expect(field).not.toHaveProperty('defaultValue')
    expect(JSON.stringify(field)).toMatch(/keeps its address/)
  })

  it('comes with a related or picked post, which shows as a card', () => {
    expect(posts.defaultPopulate).toMatchObject({ activeUntil: true })
  })
})

describe('the authors (#1880)', () => {
  it('reads their names through the reader it is given, after each read of a post', async () => {
    const authorNames = vi.fn(() => inMemoryAuthorNames([{ id: '4', name: 'Di' }]))
    const [populate] = createPosts({ contentChanged: NOWHERE, authorNames }).hooks?.afterRead ?? []
    const req = { payload: {} } as never

    const doc = await populate?.({ doc: { authors: [4] }, req } as never)

    expect(doc).toMatchObject({ populatedAuthors: [{ id: '4', name: 'Di' }] })
    expect(authorNames).toHaveBeenCalledWith(req)
  })
})
