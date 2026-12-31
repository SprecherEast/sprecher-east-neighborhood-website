import type { Payload } from 'payload'
import { describe, expect, it, vi } from 'vitest'

import { payloadSiteDocuments } from './siteDocuments'

/*
 * The publisher's view of the site (#1976): the origin it was given, a linked document's path and
 * an item's live path as the Payload adapter kit reads them (`publishedDocumentPath`,
 * `publishedItemPath`, tested on Payload beside them).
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

  it('asks the published row of an event the publisher put live, which no link can name (#1977)', async () => {
    const find = vi.fn(async () => ({ docs: [{ slug: 'tree-lighting' }] }))
    const site = payloadSiteDocuments({ find } as unknown as Payload, 'https://site.example')

    expect(await site.itemPath('events', '9')).toBe('/events/tree-lighting')
    expect(await site.publishedPath('events', '9')).toBeNull()
    expect(find).toHaveBeenCalledOnce()
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: 'events',
        where: { and: [{ id: { equals: 9 } }, { _status: { equals: 'published' } }] },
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
