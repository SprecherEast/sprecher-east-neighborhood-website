import { describe, expect, it } from 'vitest'

import { tokenKindOf } from './secrets'

describe('tokenKindOf', () => {
  it('reads the kind from the prefix', () => {
    expect(tokenKindOf('sea_abc')).toBe('access')
    expect(tokenKindOf('ser_abc')).toBe('refresh')
    expect(tokenKindOf('sec_abc')).toBe('code')
  })

  it('knows nothing of an API key or junk', () => {
    expect(tokenKindOf('5f0c1b7e-9c1d-4c1e-8b6a-0a1b2c3d4e5f')).toBeNull()
    expect(tokenKindOf('')).toBeNull()
    expect(tokenKindOf('SEA_abc')).toBeNull()
  })
})
