import { describe, expect, it } from 'vitest'

import { listLimit, MAX_LIST_LIMIT, MAX_PAGE, parsePageNumber, toPageNumbers } from './paging'

describe('parsePageNumber', () => {
  it.each([
    ['1', 1],
    ['12', 12],
    [String(MAX_PAGE), MAX_PAGE],
    [3, 3],
  ])('accepts %j', (input, expected) => {
    expect(parsePageNumber(input)).toBe(expected)
  })

  it.each([
    ['zero', '0'],
    ['a leading zero (a duplicate URL for page 2)', '02'],
    ['a negative number', '-1'],
    ['hex', '0x10'],
    ['exponent notation', '2e2'],
    ['a decimal', '1.5'],
    ['surrounding spaces', ' 2 '],
    ['above the sanity bound', String(MAX_PAGE + 1)],
    ['a huge number', '99999'],
    ['a non-integer number', 2.5],
    ['NaN', Number.NaN],
    ['true', true],
    ['an array', [2]],
    ['null', null],
    ['undefined', undefined],
  ])('rejects %s', (_label, input) => {
    expect(parsePageNumber(input)).toBeNull()
  })
})

describe('toPageNumbers', () => {
  it('numbers every page a listing needs, from 1', () => {
    expect(toPageNumbers(18, 12)).toEqual([1, 2])
    expect(toPageNumbers(24, 12)).toEqual([1, 2])
    expect(toPageNumbers(25, 12)).toEqual([1, 2, 3])
  })

  it('has no pages when there is nothing to list', () => {
    expect(toPageNumbers(0, 12)).toEqual([])
  })
})

describe('listLimit', () => {
  it('holds at most the whole number asked for', () => {
    expect(listLimit(3)).toBe(3)
    expect(listLimit(2.7)).toBe(2)
    expect(listLimit(1)).toBe(1)
  })

  it('holds no more than the most a list may ask for', () => {
    expect(listLimit(MAX_LIST_LIMIT)).toBe(MAX_LIST_LIMIT)
    expect(listLimit(MAX_LIST_LIMIT + 1)).toBe(MAX_LIST_LIMIT)
    expect(listLimit(Number.MAX_SAFE_INTEGER)).toBe(MAX_LIST_LIMIT)
  })

  it('holds nothing for less than one or a number that is not finite', () => {
    expect(listLimit(0.5)).toBe(0)
    expect(listLimit(0)).toBe(0)
    expect(listLimit(-1)).toBe(0)
    expect(listLimit(Number.NaN)).toBe(0)
    expect(listLimit(Number.POSITIVE_INFINITY)).toBe(0)
    expect(listLimit(Number.NEGATIVE_INFINITY)).toBe(0)
  })
})
