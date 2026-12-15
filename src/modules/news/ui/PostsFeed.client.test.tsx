// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { FeedPage } from '@/platform/lib'
import { expectAccessible } from '@/platform/ui/testing/expectAccessible'

// "Load more" is a server action; this tests what the feed draws around it
const loadMorePosts = vi.hoisted(() => vi.fn())
vi.mock('../actions', () => ({ loadMorePosts }))

import type { PostSummary } from '../domain/types'
import { PostsFeed } from './PostsFeed.client'

afterEach(cleanup)

const post = (n: number): PostSummary => ({
  id: String(n),
  kind: 'post',
  slug: `post-${n}`,
  title: `Post ${n}`,
  publishedAt: '2026-10-01T12:00:00.000Z',
  categories: [],
  description: null,
  image: null,
  source: null,
  currentUntil: '2026-10-05',
})

const pageOf = (items: PostSummary[], total: number): FeedPage<PostSummary> => ({
  items,
  page: 1,
  pageCount: Math.max(1, Math.ceil(total / 12)),
  total,
  pageSize: 12,
  nextCursor: total > items.length ? '2026-10-01T12:00:00.000Z|1' : null,
})

describe('the News list feed', () => {
  it('says there is no news yet when it is empty', () => {
    render(<PostsFeed initial={pageOf([], 0)} />)

    expect(screen.getByText('No news posts yet.')).toBeTruthy()
  })

  it('offers its next numbered page to a reader without JavaScript', () => {
    render(<PostsFeed initial={pageOf([post(1)], 20)} />)

    expect(screen.getByRole('link', { name: /more/i }).getAttribute('href')).toBe('/posts/page/2')
  })
})

describe('the Past news feed (#1817)', () => {
  it('says what lands there when it is empty', async () => {
    const { container } = render(<PostsFeed shelf="past" initial={pageOf([], 0)} />)

    expect(screen.getByText('No past news yet.')).toBeTruthy()
    expect(screen.getByText('News moves here once its date has passed.')).toBeTruthy()
    await expectAccessible(container)
  })

  it('links each past post to its own address, and goes on in Past news', async () => {
    const { container } = render(<PostsFeed shelf="past" initial={pageOf([post(1)], 20)} />)

    expect(screen.getByRole('link', { name: /Post 1/ }).getAttribute('href')).toBe('/posts/post-1')
    expect(screen.getByRole('link', { name: /more/i }).getAttribute('href')).toBe(
      '/past-news/page/2',
    )
    await expectAccessible(container)
  })
})
