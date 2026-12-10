import { describe, expect, it } from 'vitest'

import { findFilter, isCategorySlug } from './filters'

const COUNTS = { upcoming: 1, past: 2 }
const FILTERS = [
  { id: '3', slug: 'civic', title: 'Civic', counts: COUNTS },
  { id: '7', slug: 'parks-and-rec', title: 'Parks and Rec', counts: COUNTS },
]

describe('isCategorySlug', () => {
  it.each(['civic', 'parks-and-rec', 'family_2026', 'a'.repeat(64)])('accepts %s', (slug) => {
    expect(isCategorySlug(slug)).toBe(true)
  })

  it.each<[string, unknown]>([
    ['an empty string', ''],
    ['upper case', 'Civic'],
    ['a space', 'civic events'],
    ['a slash', 'civic/1'],
    ['an encoded character', 'civic%20'],
    ['a dot segment', '..'],
    ['a slug over 64 characters', 'a'.repeat(65)],
    ['a number', 3],
    ['an array', ['civic']],
    ['a Payload query', { equals: 'civic' }],
    ['null', null],
  ])('refuses %s', (_label, value) => {
    expect(isCategorySlug(value)).toBe(false)
  })
})

describe('findFilter', () => {
  it('finds a listed category by its slug', () => {
    expect(findFilter(FILTERS, 'parks-and-rec')).toEqual(FILTERS[1])
  })

  it.each<[string, unknown]>([
    ['a well-formed slug no category has', 'family'],
    ['a malformed slug', 'Civic'],
    ['an id instead of a slug', 3],
    ['a query object', { in: [3, 7] }],
  ])('finds nothing for %s', (_label, slug) => {
    expect(findFilter(FILTERS, slug)).toBeNull()
  })
})
