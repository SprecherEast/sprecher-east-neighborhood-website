// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { FeedPage } from '@/platform/lib'

// "Load more" is a server action; this tests the page around the feed
vi.mock('../actions', () => ({ loadMorePosts: vi.fn() }))

import type { PostSummary } from '../domain/types'
import { NewsListPage } from './NewsListPage'
import { newsListText } from './newsListText'

afterEach(cleanup)

const posts: FeedPage<PostSummary> = {
  items: [],
  page: 1,
  pageCount: 1,
  total: 0,
  pageSize: 12,
  nextCursor: null,
}

describe('the News list and Past news pages (#1817)', () => {
  it('shows a shelf’s own page with no page number and no way back', () => {
    render(<NewsListPage shelf="current" posts={posts} hasPastNews={false} />)

    expect(screen.getByText('News')).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Back to the latest news' })).toBeNull()
    expect(newsListText('current').metaTitle).toBe('News & Updates')
  })

  it('keeps numbered page 1 as main has it: its number, its tab title and the way back', () => {
    render(<NewsListPage shelf="current" page={1} posts={posts} hasPastNews={false} />)

    expect(screen.getByText('News · Page 1')).toBeTruthy()
    const back = screen.getByRole('link', { name: 'Back to the latest news' })
    expect(back.getAttribute('href')).toBe('/posts')
    expect(newsListText('current', 1).metaTitle).toBe('News & Updates — Page 1')
  })

  it('leads a numbered Past news page back to Past news', () => {
    render(<NewsListPage shelf="past" page={1} posts={posts} hasPastNews={false} />)

    expect(screen.getByText('Past news · Page 1')).toBeTruthy()
    const back = screen.getByRole('link', { name: 'Back to past news' })
    expect(back.getAttribute('href')).toBe('/past-news')
  })

  it('leads Past news’s own page back to the News list', () => {
    render(<NewsListPage shelf="past" posts={posts} hasPastNews={false} />)

    const back = screen.getByRole('link', { name: 'Back to the latest news' })
    expect(back.getAttribute('href')).toBe('/posts')
  })
})
