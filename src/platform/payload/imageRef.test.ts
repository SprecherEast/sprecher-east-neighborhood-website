import { describe, expect, it } from 'vitest'

import type { Media } from '@/payload-types'

import { toImageRef } from './imageRef'

const caption = {
  root: {
    type: 'root',
    children: [],
    direction: null,
    format: '',
    indent: 0,
    version: 1,
  },
} satisfies NonNullable<Media['caption']>

/** An upload as Payload returns it at `depth` ≥ 1, with the fields the site never reads too */
const stored: Media = {
  id: 4,
  alt: 'Park shelter',
  caption,
  credit: 'Jane Doe',
  license: 'cc-by',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  sourceUrl: 'https://example.com/park',
  folder: 2,
  updatedAt: '2026-11-01T10:00:00.000Z',
  createdAt: '2026-10-01T10:00:00.000Z',
  url: '/api/media/file/park.jpg',
  thumbnailURL: '/api/media/file/park-300x300.jpg',
  filename: 'park.jpg',
  mimeType: 'image/jpeg',
  filesize: 123_456,
  width: 2400,
  height: 1600,
  focalX: 30,
  focalY: 70,
  sizes: {
    og: {
      url: '/api/media/file/park-1200x630.jpg',
      width: 1200,
      height: 630,
      mimeType: 'image/jpeg',
      filesize: 45_678,
      filename: 'park-1200x630.jpg',
    },
    // A size Payload skipped (the upload was smaller) comes back with no file
    xlarge: {
      url: null,
      width: null,
      height: null,
      mimeType: null,
      filesize: null,
      filename: null,
    },
  },
}

describe('toImageRef', () => {
  it('maps a loaded upload to our own image, with only the fields the site reads', () => {
    expect(toImageRef(stored)).toEqual({
      id: 4,
      url: '/api/media/file/park.jpg',
      alt: 'Park shelter',
      width: 2400,
      height: 1600,
      focalX: 30,
      focalY: 70,
      sizes: { og: { url: '/api/media/file/park-1200x630.jpg', width: 1200, height: 630 } },
      caption,
      credit: 'Jane Doe',
      license: 'cc-by',
      licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
      sourceUrl: 'https://example.com/park',
      mimeType: 'image/jpeg',
      filename: 'park.jpg',
      updatedAt: '2026-11-01T10:00:00.000Z',
    })
  })

  it('leaves out what the CMS keeps for itself (folder, file size, created date)', () => {
    const image = toImageRef(stored)
    for (const key of ['folder', 'filesize', 'createdAt', 'thumbnailURL'])
      expect(image, key).not.toHaveProperty(key)
  })

  it('gives each missing optional field as null, and no sized versions when there are none', () => {
    const bare = { id: 5, alt: 'Street', updatedAt: '', createdAt: '' } as Media
    expect(toImageRef(bare)).toEqual({
      id: 5,
      url: null,
      alt: 'Street',
      width: null,
      height: null,
      focalX: null,
      focalY: null,
      sizes: {},
      caption: null,
      credit: null,
      license: null,
      licenseUrl: null,
      sourceUrl: null,
      mimeType: null,
      filename: null,
      updatedAt: null,
    })
  })

  it('has no image when the field holds only an id (not loaded)', () => {
    expect(toImageRef(4)).toBeNull()
  })

  it('has no image when the field is empty', () => {
    expect(toImageRef(null)).toBeNull()
    expect(toImageRef(undefined)).toBeNull()
  })
})
