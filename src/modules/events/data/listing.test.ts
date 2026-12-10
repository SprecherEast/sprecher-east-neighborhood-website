import { describe, expect, it } from 'vitest'

import { inListing } from './listing'

const TODAY = '2026-10-19T00:00:00.000Z'

describe('inListing', () => {
  it('keeps published events in the scope', () => {
    expect(inListing('upcoming', TODAY)).toEqual({
      and: [{ _status: { equals: 'published' } }, { date: { greater_than_equal: TODAY } }],
    })
  })

  it('also keeps only the category given, by its stored id', () => {
    expect(inListing('past', TODAY, '7')).toEqual({
      and: [
        { _status: { equals: 'published' } },
        { date: { less_than: TODAY } },
        { categories: { in: [7] } },
      ],
    })
  })

  it('keeps no event for a category id that is no stored id (#1826)', () => {
    expect(inListing('past', TODAY, 'civic')).toEqual({
      and: [
        { _status: { equals: 'published' } },
        { date: { less_than: TODAY } },
        { id: { exists: false } },
      ],
    })
  })
})
