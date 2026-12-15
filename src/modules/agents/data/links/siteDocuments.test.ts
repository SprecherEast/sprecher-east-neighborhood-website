import type { Payload } from 'payload'
import { describe, expect, it, vi } from 'vitest'

import { payloadSiteDocuments } from './siteDocuments'

/*
 * The publisher's view of the site (#1976): the origin it was given, and a linked document's path
 * as the Payload adapter kit reads it (`publishedDocumentPath`, tested on Payload beside it).
 */

describe('the site’s own documents', () => {
  it('keeps the origin and asks the published row of the document a link names', async () => {
    const find = vi.fn(async () => ({ docs: [{ slug: 'holiday-pickup' }] }))
    const site = payloadSiteDocuments({ find } as unknown as Payload, 'https://site.example')

    expect(site.origin).toBe('https://site.example')
    expect(await site.publishedPath('posts', '7')).toBe('/posts/holiday-pickup')
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: 'posts',
        where: { and: [{ id: { equals: 7 } }, { _status: { equals: 'published' } }] },
      }),
    )
  })

  it('lets a read that fails throw', async () => {
    const find = vi.fn(async () => {
      throw new Error('database locked')
    })
    const site = payloadSiteDocuments({ find } as unknown as Payload, 'https://site.example')

    await expect(site.publishedPath('pages', '3')).rejects.toThrow('database locked')
  })
})
