import { describe, expect, it } from 'vitest'

import { isAddressSegment } from './addressSegment'

describe('isAddressSegment', () => {
  it.each(['potluck', 'block-party-2026', 'spring_cleanup', 'Home'])('accepts %s', (slug) => {
    expect(isAddressSegment(slug)).toBe(true)
  })

  it.each(['/x', '\\x', '../x', '//x', 'x/y', '.', '..', 'a.b', '', ' x', 'x?y', 'x#y', 'café'])(
    'refuses %j, which could lead off the item’s own address',
    (slug) => {
      expect(isAddressSegment(slug)).toBe(false)
    },
  )

  it('refuses anything that is not text', () => {
    expect(isAddressSegment(null)).toBe(false)
    expect(isAddressSegment(undefined)).toBe(false)
    expect(isAddressSegment(7)).toBe(false)
  })
})
