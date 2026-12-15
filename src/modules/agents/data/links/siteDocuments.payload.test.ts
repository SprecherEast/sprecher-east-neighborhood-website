import { describe, expect, it } from 'vitest'

import { bootPayload, paragraph } from '@/platform/payload/testing/inMemoryPayload'

import { payloadSiteDocuments } from './siteDocuments'

/*
 * Where a link to one of the site's own documents goes, for the publisher's link check (#1976), on
 * real Payload: only a published page or post has a path; a draft, an id no document has, an id
 * that is no stored id and a collection a link can't name have none.
 */

describe('the site’s own documents, on Payload', () => {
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
    const site = payloadSiteDocuments(payload, 'https://site.example')

    expect(site.origin).toBe('https://site.example')
    expect(await site.publishedPath('posts', String(live.id))).toBe('/posts/holiday-pickup')
    expect(await site.publishedPath('posts', String(draft.id))).toBeNull()
    expect(await site.publishedPath('posts', '987654')).toBeNull()
    expect(await site.publishedPath('posts', 'not-an-id')).toBeNull()
    expect(await site.publishedPath('users', '1')).toBeNull()
  }, 60_000)
})
