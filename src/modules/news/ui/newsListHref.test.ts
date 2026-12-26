import { describe, expect, it } from 'vitest'

import { newsListHref } from './newsListHref'

describe('newsListHref', () => {
  it('gives the News list and its numbered pages', () => {
    expect(newsListHref('current')).toBe('/posts')
    expect(newsListHref('current', 1)).toBe('/posts')
    expect(newsListHref('current', 3)).toBe('/posts/page/3')
  })

  // Outside /posts/<slug>, so no post's address can ever be the archive's (#1817)
  it('gives Past news and its numbered pages, at an address no post can take', () => {
    expect(newsListHref('past')).toBe('/past-news')
    expect(newsListHref('past', 2)).toBe('/past-news/page/2')
  })
})
