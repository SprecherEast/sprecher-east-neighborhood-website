import { describe, expect, it } from 'vitest'

import { toSearchHref } from './searchHref'

describe('toSearchHref', () => {
  it('puts the trimmed query in the address, encoded', () => {
    expect(toSearchHref(' bike & walk ')).toBe('/search?q=bike%20%26%20walk')
  })

  it('links to the plain search page when there is no query', () => {
    expect(toSearchHref('')).toBe('/search')
    expect(toSearchHref('   ')).toBe('/search')
  })
})
