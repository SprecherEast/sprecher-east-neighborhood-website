import { describe, expect, it } from 'vitest'

import type { ImageRef, RichTextValue } from '@/platform/lib'

import { heroHasPhoto } from './hero'

const image = {
  url: '/api/media/file/pond.jpg',
  alt: 'The pond',
  width: 1600,
  height: 900,
} as ImageRef
const body = { root: {} } as unknown as RichTextValue

// The page's first screen has one early picture (#2036): the hero's photo when it draws one,
// otherwise the faint backdrop behind the page
describe('heroHasPhoto', () => {
  it('is true when a high or a medium hero has an image', () => {
    expect(heroHasPhoto({ variant: 'high', image, links: [] })).toBe(true)
    expect(heroHasPhoto({ variant: 'medium', image, links: [] })).toBe(true)
  })

  it('is false for a photo hero without an image, a low hero, or no hero', () => {
    expect(heroHasPhoto({ variant: 'high', links: [] })).toBe(false)
    expect(heroHasPhoto({ variant: 'medium', links: [] })).toBe(false)
    expect(heroHasPhoto({ variant: 'low', body })).toBe(false)
    expect(heroHasPhoto(null)).toBe(false)
  })
})
