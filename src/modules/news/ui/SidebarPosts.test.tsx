// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { expectAccessible } from '@/platform/ui/testing/expectAccessible'

import type { PostSummary } from '../domain/types'
import { SidebarPosts } from './SidebarPosts'

afterEach(cleanup)

const post: PostSummary = {
  id: '7',
  kind: 'post',
  slug: 'council-recap',
  title: 'Council recap',
  publishedAt: '2026-10-01T12:00:00.000Z',
  categories: [],
  description: null,
  image: null,
  source: null,
  currentUntil: null,
}

describe('SidebarPosts', () => {
  it('links each post to its own page, under the list’s title', async () => {
    const { container } = render(<SidebarPosts posts={[post]} title="You May Also Like" />)

    expect(screen.getByRole('heading', { name: 'You May Also Like' })).toBeTruthy()
    const link = screen.getByRole('link', { name: /Council recap/ })
    expect(link.getAttribute('href')).toBe('/posts/council-recap')
    await expectAccessible(container)
  })

  it('draws nothing without posts', () => {
    const { container } = render(<SidebarPosts posts={[]} />)
    expect(container.innerHTML).toBe('')
  })
})
