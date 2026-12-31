import { describe, expect, it, vi } from 'vitest'

/**
 * The join (#1919): Site pages follows redirects, and the app shell hands it News' and Events'
 * lookups, one for each kind of item that is theirs.
 */

const mocks = vi.hoisted(() => ({
  createRedirects: vi.fn(() => 'the component'),
  findPostAddress: vi.fn(),
  findEventAddress: vi.fn(),
}))
vi.mock('@/modules/site/server', () => ({ createRedirects: mocks.createRedirects }))
vi.mock('@/modules/news/server', () => ({ findPostAddress: mocks.findPostAddress }))
vi.mock('@/modules/events/server', () => ({ findEventAddress: mocks.findEventAddress }))

import { PayloadRedirects } from './redirects'

describe('the redirect follower of the pages', () => {
  it('is Site pages’ follower, given News’ lookup for a post and Events’ for an event', () => {
    expect(PayloadRedirects).toBe('the component')
    expect(mocks.createRedirects).toHaveBeenCalledWith({
      post: mocks.findPostAddress,
      event: mocks.findEventAddress,
    })
  })
})
