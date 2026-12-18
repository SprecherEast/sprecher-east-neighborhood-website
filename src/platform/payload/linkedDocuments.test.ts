import { describe, expect, it } from 'vitest'

import { bootPayload, paragraph } from './testing/inMemoryPayload'
import { LINKED_COLLECTIONS, publishedDocumentPath, publishedItemPath } from './linkedDocuments'

/*
 * Where an editor's link to one of the site's own documents goes, on real Payload (#1976): only a
 * published page or post has a path; a draft, an id no document has, an id that is no stored id
 * and a collection a link can't name have none. An item of an agent's suggestion collection, an
 * event too, has the path it is live at (#1977), though a link can't name an event.
 */

describe('a linked document’s published path, on Payload', () => {
  it('names the collections the editor’s link can point at', () => {
    expect(LINKED_COLLECTIONS).toEqual(['pages', 'posts'])
  })

  it('gives the path of a published page or post, and none for anything else', async () => {
    const { payload } = await bootPayload()
    const post = (slug: string, _status: 'draft' | 'published') =>
      payload.create({
        collection: 'posts',
        data: { title: slug, slug, content: paragraph('Text.') as never, _status },
        draft: _status === 'draft',
        overrideAccess: true,
        context: { disableRevalidate: true },
      })
    const live = await post('holiday-pickup', 'published')
    const draft = await post('not-yet', 'draft')

    expect(await publishedDocumentPath(payload, 'posts', String(live.id))).toBe(
      '/posts/holiday-pickup',
    )
    expect(await publishedDocumentPath(payload, 'posts', String(draft.id))).toBeNull()
    expect(await publishedDocumentPath(payload, 'posts', '987654')).toBeNull()
    expect(await publishedDocumentPath(payload, 'posts', 'not-an-id')).toBeNull()
    expect(await publishedDocumentPath(payload, 'users', '1')).toBeNull()
  }, 60_000)
})

describe('a suggested item’s published path, on Payload (#1977)', () => {
  it('gives the path a published event or post is live at, and none for a draft', async () => {
    const { payload } = await bootPayload()
    const event = (slug: string, _status: 'draft' | 'published') =>
      payload.create({
        collection: 'events',
        data: { title: slug, slug, date: '2027-05-01T00:00:00.000Z', _status },
        draft: _status === 'draft',
        overrideAccess: true,
        context: { disableRevalidate: true },
      })
    const live = await event('tree-lighting', 'published')
    const draft = await event('not-yet', 'draft')
    const post = await payload.create({
      collection: 'posts',
      data: {
        title: 'Pickup',
        slug: 'leaf-pickup',
        content: paragraph('Text.') as never,
        _status: 'published',
      },
      overrideAccess: true,
      context: { disableRevalidate: true },
    })

    expect(await publishedItemPath(payload, 'events', String(live.id))).toBe(
      '/events/tree-lighting',
    )
    expect(await publishedItemPath(payload, 'posts', String(post.id))).toBe('/posts/leaf-pickup')
    expect(await publishedItemPath(payload, 'events', String(draft.id))).toBeNull()
    expect(await publishedItemPath(payload, 'events', 'not-an-id')).toBeNull()
    expect(await publishedDocumentPath(payload, 'events', String(live.id))).toBeNull()
  }, 60_000)
})
