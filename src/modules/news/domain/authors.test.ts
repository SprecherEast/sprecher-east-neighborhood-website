import { describe, expect, it } from 'vitest'

import { formatAuthors, inEditorsOrder } from './authors'

describe('formatAuthors', () => {
  it('returns an empty string when there are no authors', () => {
    expect(formatAuthors([])).toBe('')
  })

  it('returns a single name as it is', () => {
    expect(formatAuthors(['Ana'])).toBe('Ana')
  })

  it('joins two names with "and"', () => {
    expect(formatAuthors(['Ana', 'Ben'])).toBe('Ana and Ben')
  })

  it('separates three or more names with commas and "and" before the last, without a serial comma', () => {
    expect(formatAuthors(['Ana', 'Ben', 'Cy'])).toBe('Ana, Ben and Cy')
    expect(formatAuthors(['Ana', 'Ben', 'Cy', 'Di'])).toBe('Ana, Ben, Cy and Di')
  })
})

describe('inEditorsOrder (#1880)', () => {
  const ana = { id: '1', name: 'Ana' }
  const ben = { id: '2', name: 'Ben' }

  it('puts the accounts found in the order the editors set, whatever order they came in', () => {
    expect(inEditorsOrder(['2', '1'], [ana, ben])).toEqual([ben, ana])
  })

  it('leaves out an author whose account was not found', () => {
    expect(inEditorsOrder(['1', '9', '2'], [ben, ana])).toEqual([ana, ben])
    expect(inEditorsOrder(['9'], [])).toEqual([])
  })

  it('keeps an account with no name, as an author with an empty name', () => {
    expect(inEditorsOrder(['3'], [{ id: '3', name: null }])).toEqual([{ id: '3', name: null }])
  })

  it('gives each author its id and name only, whatever else the read gave', () => {
    const withMore = { ...ana, email: 'ana@example.com' }

    const [author] = inEditorsOrder(['1'], [withMore])

    expect(Object.keys(author ?? {})).toEqual(['id', 'name'])
  })
})
