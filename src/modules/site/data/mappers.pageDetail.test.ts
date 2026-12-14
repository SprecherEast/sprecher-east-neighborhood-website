import { describe, expect, it } from 'vitest'

import type { Page } from '@/payload-types'

import { toPageDetail } from './mappers'

/* `toPageDetail` (mappers.ts): the stored page as the site's own `PageDetail`, nothing more. */

const photo = { id: 7, url: '/api/media/file/dusk.jpg', alt: 'Dusk', width: 1920, height: 983 }
const stored = {
  id: 1,
  title: 'Get involved',
  slug: 'get-involved',
  hero: { type: 'none' },
  layout: [],
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-02T00:00:00.000Z',
  _status: 'published',
} as unknown as Page

describe('toPageDetail', () => {
  // #777: the stored upload becomes the plain image the page draws behind its content
  it('gives the page’s backdrop photo as an image', () => {
    expect(toPageDetail({ ...stored, backdrop: photo } as Page).backdrop).toMatchObject(photo)
  })

  it('gives the link-preview picture of its search-engine fields as an image', () => {
    const meta = {
      title: 'Get involved',
      description: 'Join us',
      image: { ...photo, sizes: {}, createdAt: '2026-11-01' },
    }

    const detail = toPageDetail({ ...stored, meta } as Page)

    expect(detail.meta).toMatchObject({ title: 'Get involved', description: 'Join us' })
    expect(detail.meta?.image).toMatchObject(photo)
    expect(detail.meta?.image).not.toHaveProperty('createdAt')
  })

  it('gives none when the page has no photo, or only its id (not loaded)', () => {
    expect(toPageDetail({ ...stored, backdrop: null }).backdrop).toBeNull()
    expect(toPageDetail({ ...stored, backdrop: 7 }).backdrop).toBeNull()
    expect(toPageDetail(stored).backdrop).toBeNull()
  })

  it('gives search-engine fields left empty as none, and none at all when the page has none', () => {
    expect(toPageDetail({ ...stored, meta: {} }).meta).toEqual({
      title: null,
      description: null,
      image: null,
    })
    expect(toPageDetail(stored).meta).toBeNull()
  })

  it('carries only the fields the site draws: no stored field outside the page’s own type', () => {
    expect(toPageDetail(stored)).toEqual({
      slug: 'get-involved',
      title: 'Get involved',
      hero: null,
      layout: [],
      backdrop: null,
      meta: null,
    })
  })

  it('maps the hero and the layout as the page draws them', () => {
    const page = {
      ...stored,
      hero: { type: 'mediumImpact', links: [{ link: { type: 'custom', url: '/events' } }] },
      layout: [{ blockType: 'cta', id: 'c1', links: [] }],
    } as unknown as Page

    const detail = toPageDetail(page)

    expect(detail.hero).toMatchObject({ variant: 'medium', links: [{ href: '/events' }] })
    expect(detail.layout).toEqual([{ blockType: 'cta', links: [] }])
  })
})
