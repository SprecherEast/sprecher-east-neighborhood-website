import { describe, expect, it } from 'vitest'

import { isAccountId } from './ids'

describe('isAccountId (#1338, #1902)', () => {
  it.each([1, 7, Number.MAX_SAFE_INTEGER])('takes %j, a whole number above zero', (value) => {
    expect(isAccountId(value)).toBe(true)
  })

  it.each([0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, Number.NaN, '7', null, undefined])(
    'refuses %j',
    (value) => {
      expect(isAccountId(value)).toBe(false)
    },
  )
})
