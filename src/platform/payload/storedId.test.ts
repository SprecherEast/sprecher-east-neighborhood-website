import { describe, expect, it } from 'vitest'

import { toItemId, toStoredId } from './storedId'

describe('the stored id and the kernel’s opaque id (#1826)', () => {
  it('gives the core a stored id as text, and reads it back unchanged', () => {
    expect(toItemId(42)).toBe('42')
    expect(toStoredId(toItemId(42))).toBe(42)
    expect(toStoredId(toItemId(Number.MAX_SAFE_INTEGER))).toBe(Number.MAX_SAFE_INTEGER)
  })

  it.each([
    ['empty text', ''],
    ['zero', '0'],
    ['a negative number', '-3'],
    ['a leading zero', '07'],
    ['a decimal', '1.5'],
    ['exponent notation', '1e3'],
    ['hex', '0x10'],
    ['surrounding spaces', ' 4 '],
    ['a slug', 'parks'],
    ['past the safe integers', '9007199254740993'],
  ])('reads %s as no stored id', (_label, id) => {
    expect(toStoredId(id)).toBeNull()
  })
})
