import { describe, expect, it, vi } from 'vitest'

// Payload and the data cache are replaced: this checks how the list of redirects is cached
const mocks = vi.hoisted(() => ({ cache: vi.fn() }))
vi.mock('server-only', () => ({}))
vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('payload', () => ({ getPayload: async () => ({ find: async () => ({ docs: [] }) }) }))
vi.mock('next/cache', () => ({
  unstable_cache: (fn: () => unknown, keys: string[], options: unknown) => {
    mocks.cache(keys, options)
    return fn
  },
}))

import { LOOKUP_CACHE_SECONDS, REDIRECTS_CACHE_TAG } from '../domain/cacheTags'

import { listRedirects } from './redirects'

describe('listRedirects', () => {
  it('is cached under its tag, and for a limited time in case a save was still committing', async () => {
    expect(await listRedirects()).toEqual([])
    expect(mocks.cache).toHaveBeenCalledWith(['redirects'], {
      tags: [REDIRECTS_CACHE_TAG],
      revalidate: LOOKUP_CACHE_SECONDS,
    })
  })
})
