import { describe, expect, it } from 'vitest'

import { postAddress, postHref } from './postHref'

describe('postHref', () => {
  it('links a post to its own page', () => {
    expect(postHref({ kind: 'post', slug: 'road-study' })).toBe('/posts/road-study')
  })

  it('links an event in search results to the event’s page, not a post’s (#200)', () => {
    expect(postHref({ kind: 'event', slug: 'council' })).toBe('/events/council')
  })
})

describe('postAddress', () => {
  it('is the post’s page, for a redirect', () => {
    expect(postAddress('road-study')).toBe('/posts/road-study')
  })

  it.each([null, '', '//evil.example', '/\\evil.example', '/evil.example', '../admin'])(
    'is nothing for the slug %j, which is not one safe part of an address',
    (slug) => {
      expect(postAddress(slug)).toBeNull()
    },
  )
})
