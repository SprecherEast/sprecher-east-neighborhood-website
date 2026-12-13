import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('next/headers', () => ({ draftMode: async () => ({ isEnabled: false }) }))
vi.mock('../data/pages', () => ({ getPageBySlug: vi.fn() }))
// `cache` keeps one answer per request; here every call must reach the data
vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  cache: <T>(fn: T) => fn,
}))

import * as pages from '../data/pages'
import { getPageBySlug } from './getPageBySlug'

/* The mapping itself is `toPageDetail`'s (data/mappers.pageDetail.test.ts); here, the use case. */

const stored = vi.mocked(pages.getPageBySlug)
const page = {
  id: 1,
  title: 'Get involved',
  slug: 'get-involved',
  hero: { type: 'none' },
  layout: [],
  createdAt: '2026-11-01T00:00:00.000Z',
}

beforeEach(() => vi.clearAllMocks())

describe('getPageBySlug', () => {
  it('gives the published page as the site’s own page type', async () => {
    stored.mockResolvedValue(page as never)

    expect(await getPageBySlug('get-involved')).toEqual({
      slug: 'get-involved',
      title: 'Get involved',
      hero: null,
      layout: [],
      backdrop: null,
      meta: null,
    })
    expect(stored).toHaveBeenCalledWith('get-involved', { draft: false })
  })

  it('gives no page when there is none', async () => {
    stored.mockResolvedValue(null)

    expect(await getPageBySlug('gone')).toBeNull()
  })
})
