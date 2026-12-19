// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import type { ImageRef } from '@/platform/lib/content'

import { Media } from './Media'

afterEach(cleanup)

const photo = {
  id: 1,
  alt: 'A park scene',
  url: '/api/media/file/park.webp',
  width: 1670,
  height: 941,
  mimeType: 'image/webp',
  focalX: 25,
  focalY: 75,
  updatedAt: '2026-10-01T12:00:00.000Z',
  createdAt: '2026-10-01T12:00:00.000Z',
} as ImageRef

describe('Media', () => {
  it("crops around the upload's focal point only when asked (#1013)", () => {
    const { rerender } = render(<Media fill atFocalPoint resource={photo} />)
    expect(screen.getByRole('img').style.objectPosition).toBe('25% 75%')

    rerender(<Media fill resource={photo} />)
    expect(screen.getByRole('img').style.objectPosition).toBe('')
  })

  // One flag for the first screen's largest picture (#2036): eager at high fetch priority, as
  // Next.js 16's image docs advise over `preload`. Every other picture waits until it nears the
  // screen.
  it('loads the first-screen picture at once, at high priority, and every other one lazily', () => {
    const { rerender } = render(<Media firstScreen resource={photo} />)
    const early = screen.getByRole('img')
    expect(early.getAttribute('loading')).toBe('eager')
    expect(early.getAttribute('fetchpriority')).toBe('high')

    rerender(<Media resource={photo} />)
    const later = screen.getByRole('img')
    expect(later.getAttribute('loading')).toBe('lazy')
    expect(later.getAttribute('fetchpriority')).toBeNull()
  })
})
