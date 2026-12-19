import { describe, expect, it } from 'vitest'

import { documentHref, HOME_PAGE_SLUG, safeDocumentHref } from './documentHref'

describe('documentHref', () => {
  it('serves pages at the root and the home page at /', () => {
    expect(documentHref('pages', 'about')).toBe('/about')
    expect(documentHref('pages', 'home')).toBe('/')
  })

  it('serves every other collection under its own path', () => {
    expect(documentHref('posts', 'hello')).toBe('/posts/hello')
    expect(documentHref('events', 'potluck')).toBe('/events/potluck')
  })

  it('names the front page once, and only a page with that slug lives at /', () => {
    expect(HOME_PAGE_SLUG).toBe('home')
    expect(documentHref('pages', HOME_PAGE_SLUG)).toBe('/')
    expect(documentHref('posts', HOME_PAGE_SLUG)).toBe('/posts/home')
    expect(documentHref('events', HOME_PAGE_SLUG)).toBe('/events/home')
  })
})

describe('safeDocumentHref', () => {
  it('is the content’s address for a safe slug', () => {
    expect(safeDocumentHref('pages', 'about')).toBe('/about')
    expect(safeDocumentHref('posts', 'hello')).toBe('/posts/hello')
  })

  it.each([null, undefined, '', '//evil.example', '/\\evil.example', '/evil.example', '../admin'])(
    'is nothing for the slug %j, which is not one safe part of an address',
    (slug) => {
      expect(safeDocumentHref('posts', slug)).toBeNull()
    },
  )
})
