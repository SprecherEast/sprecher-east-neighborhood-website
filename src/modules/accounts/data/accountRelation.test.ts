import { describe, expect, it } from 'vitest'

import { toAccountId } from './accountRelation'

describe('toAccountId', () => {
  it('reads the id from an id, a row, or nothing, as the core’s id (#1908)', () => {
    expect(toAccountId(7)).toBe('7')
    expect(toAccountId({ id: 8 })).toBe('8')
    expect(toAccountId(null)).toBeNull()
    expect(toAccountId(undefined)).toBeNull()
  })
})
