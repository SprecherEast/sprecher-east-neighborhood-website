import { describe, expect, it } from 'vitest'

import { generatePreviewPath, publicPath } from './generatePreviewPath'

/** The site path of a published item, shared by previews and by links the AI agent address answers. */
describe('publicPath', () => {
  it('puts the collection prefix before the encoded slug', () => {
    expect(publicPath('posts', 'holiday-trash')).toBe('/posts/holiday-trash')
    expect(publicPath('events', 'a b')).toBe('/events/a%20b')
    expect(publicPath('pages', 'about')).toBe('/about')
  })

  it('is the path a preview opens', () => {
    const url = generatePreviewPath({ collection: 'events', slug: 'a b', req: {} as never })
    expect(new URLSearchParams(url?.split('?')[1]).get('path')).toBe('/events/a%20b')
  })
})
