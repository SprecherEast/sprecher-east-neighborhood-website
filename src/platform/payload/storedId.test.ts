import { describe, expect, it } from 'vitest'

import { MAX_ITEM_ID_LENGTH } from '@/platform/lib/itemId'

import { MATCHES_NO_ROW, isStoredId, toItemId, toStoredId, toStoredIds } from './storedId'

describe('the stored id and the kernel’s opaque id (#1826)', () => {
  it('gives the core a stored id as text, and reads it back unchanged', () => {
    expect(toItemId(42)).toBe('42')
    expect(toStoredId(toItemId(42))).toBe(42)
    expect(toStoredId(toItemId(Number.MAX_SAFE_INTEGER))).toBe(Number.MAX_SAFE_INTEGER)
  })

  it('gives ids within the kernel’s length, so an edge may refuse longer text (#1908)', () => {
    expect(toItemId(Number.MAX_SAFE_INTEGER).length).toBeLessThanOrEqual(MAX_ITEM_ID_LENGTH)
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

describe('a stored id as the database keeps it (#1908)', () => {
  it.each([1, 7, Number.MAX_SAFE_INTEGER])('takes %j, a whole number above zero', (value) => {
    expect(isStoredId(value)).toBe(true)
  })

  it.each([0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, Number.NaN, '7', null, undefined, {}])(
    'refuses %j',
    (value) => {
      expect(isStoredId(value)).toBe(false)
    },
  )
})

describe('the stored ids a list of the core’s ids names', () => {
  it('reads each id back, in order', () => {
    expect(toStoredIds(['5', '2', toItemId(9)])).toEqual([5, 2, 9])
  })

  it('drops an id that names no stored item, and gives nothing for none', () => {
    expect(toStoredIds(['5', 'abc', '-1', '', '07'])).toEqual([5])
    expect(toStoredIds(['abc'])).toEqual([])
    expect(toStoredIds([])).toEqual([])
  })
})

describe('the filter that matches no row', () => {
  it('asks for a row with no id, which no stored row is', () => {
    expect(MATCHES_NO_ROW).toEqual({ id: { exists: false } })
  })
})
