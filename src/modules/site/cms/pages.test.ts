import type { Block, Field, PayloadRequest } from 'payload'
import { describe, expect, it, vi } from 'vitest'

import { draftContentAccess } from '@/platform/payload/draftContentAccess'
import { populatePublishedAt } from '@/platform/payload/populatePublishedAt'

import { announcementsOf, NOWHERE } from '@/platform/payload/testing/announcements'

import { createPagesCollection as createWith } from './pages'
import { SITE_LAYOUT_BLOCKS } from './layoutBlocks'

const block = (slug: string): Block => ({ slug, fields: [] })
const createPagesCollection = (options: { layoutBlocks: Block[] }) =>
  createWith({ ...options, contentChanged: NOWHERE })

/** The `layout` blocks field inside the Pages collection's tabs. */
const layoutField = (fields: Field[]) => {
  for (const field of fields) {
    if (field.type === 'tabs') {
      for (const tab of field.tabs) {
        const layout = tab.fields.find((f) => 'name' in f && f.name === 'layout')
        if (layout?.type === 'blocks') return layout
      }
    }
  }
  throw new Error('Pages has no layout field')
}

describe('createPagesCollection', () => {
  it('offers the layout blocks it is given, in that order', () => {
    const pages = createPagesCollection({ layoutBlocks: [block('cta'), block('formBlock')] })

    expect(layoutField(pages.fields).blocks.map((b) => b.slug)).toEqual(['cta', 'formBlock'])
  })

  it('shows drafts to staff only, like every content collection', () => {
    expect(createPagesCollection({ layoutBlocks: [] }).access).toBe(draftContentAccess)
  })

  it('sets the publish date', () => {
    expect(createPagesCollection({ layoutBlocks: [] }).hooks?.beforeChange).toEqual([
      populatePublishedAt,
    ])
  })

  // The adapter at the app edge turns these into the page, every CMS page and the sitemap (#1765)
  it('announces a published save, a take-back and a delete as a site page, by slug', () => {
    const announced = announcementsOf((contentChanged) =>
      createWith({ layoutBlocks: [], contentChanged }),
    )

    expect(announced).toEqual({
      published: [{ area: 'site', type: 'page', id: 'potluck', itemId: '7' }],
      renamed: [
        { area: 'site', type: 'page', id: 'potluck', previousId: 'old-potluck', itemId: '7' },
      ],
      takenBack: [{ area: 'site', type: 'page', id: 'potluck' }],
      draft: [],
      seed: [],
      deleted: [{ area: 'site', type: 'page', id: 'potluck' }],
    })
  })

  // The page draws it faded behind its content (#777); it is never required, so a page without one is unchanged
  it('offers an optional backdrop photo from the media library, in the sidebar', () => {
    const { fields } = createPagesCollection({ layoutBlocks: [] })
    const backdrop = fields.find((field) => 'name' in field && field.name === 'backdrop')

    expect(backdrop).toMatchObject({
      type: 'upload',
      relationTo: 'media',
      admin: { position: 'sidebar' },
    })
    expect(backdrop && 'required' in backdrop && backdrop.required).toBeFalsy()
  })

  // A video would loop behind the page as motion, and a PDF can't be drawn as a photo
  it('takes pictures only, not the videos and PDFs the media library also holds', () => {
    const { fields } = createPagesCollection({ layoutBlocks: [] })
    const backdrop = fields.find((field) => 'name' in field && field.name === 'backdrop')

    expect(backdrop).toMatchObject({ filterOptions: { mimeType: { contains: 'image/' } } })
  })

  it('previews a page at its address on the site', () => {
    vi.stubEnv('PREVIEW_SECRET', 'shh')
    const { admin } = createPagesCollection({ layoutBlocks: [] })
    const preview = admin?.preview?.(
      { slug: 'about' },
      { locale: 'en', req: {} as PayloadRequest, token: null },
    )

    expect(preview).toBe(
      '/next/preview?slug=about&collection=pages&path=%2Fabout&previewSecret=shh',
    )
  })
})

describe('SITE_LAYOUT_BLOCKS', () => {
  it('lists the site’s own page-builder blocks in the order editors see them', () => {
    expect(SITE_LAYOUT_BLOCKS.map((b) => b.slug)).toEqual([
      'cta',
      'content',
      'section',
      'mediaBlock',
      'mapBlock',
      'archive',
    ])
  })
})
