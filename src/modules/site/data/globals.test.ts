import { beforeEach, describe, expect, it, vi } from 'vitest'

// Payload is replaced: this checks the query. How the reads are cached is the composition
// root's, and `testing/composition.test.ts` checks it.
const mocks = vi.hoisted(() => ({ findGlobal: vi.fn() }))
vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('payload', () => ({ getPayload: async () => ({ findGlobal: mocks.findGlobal }) }))

import { getFooterContent, getHeaderLinks } from './globals'

beforeEach(() => {
  mocks.findGlobal.mockReset().mockResolvedValue({ id: 1, navItems: [] })
})

describe.each([
  ['header', getHeaderLinks],
  ['footer', getFooterContent],
])('the %s', (slug, get) => {
  it('loads its links with their pages populated, so page links resolve to addresses', async () => {
    await get()

    expect(mocks.findGlobal).toHaveBeenCalledExactlyOnceWith({
      slug,
      depth: 1,
      overrideAccess: true,
    })
  })
})
