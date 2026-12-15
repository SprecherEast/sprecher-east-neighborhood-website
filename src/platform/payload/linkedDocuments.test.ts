import { describe, expect, it } from 'vitest'

import { bootPayload, paragraph } from './testing/inMemoryPayload'
import { LINKED_COLLECTIONS, publishedDocumentPath } from './linkedDocuments'

/*
 * Where an editor's link to one of the site's own documents goes, on real Payload (#1976): only a
 * published page or post has a path; a draft, an id no document has, an id that is no stored id
 * and a collection a link can't name have none.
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
