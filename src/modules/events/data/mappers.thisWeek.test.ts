import { describe, expect, it } from 'vitest'

import type { Category, EventsThisWeekBlock } from '@/payload-types'

import { toThisWeekRequest, toWindowRowQuery } from './mappers'

const family = { id: 4, title: 'Family', slug: 'family' } as Category

const rows: EventsThisWeekBlock['rows'] = [
  { title: 'Coming up', source: 'all', limit: 3 },
  { title: 'Civic and official', source: 'official', limit: 9 },
  { title: 'Family', source: 'category', category: family, limit: 3 },
]

describe('toThisWeekRequest (#122)', () => {
  it('asks each row for its events, naming a category row’s category', () => {
    expect(toThisWeekRequest({ id: 'b1', heading: 'This week', days: 5, rows })).toEqual({
      id: 'b1',
      heading: 'This week',
      days: 5,
      rows: [
        {
          title: 'Coming up',
          query: { source: 'all', limit: 3 },
          category: null,
        },
        {
          title: 'Civic and official',
          query: { source: 'official', limit: 6 },
          category: null,
        },
        {
          title: 'Family',
          query: { source: 'category', categoryId: '4', limit: 3 },
          category: { slug: 'family', title: 'Family' },
        },
      ],
    })
  })

  it('names no category when a category row’s category isn’t loaded', () => {
    const request = toThisWeekRequest({
      heading: 'This week',
      days: 7,
      rows: [{ title: 'Family', source: 'category', category: 4, limit: 3 }],
    })
    expect(request.rows[0]?.category).toBeNull()
  })

  it('has no rows when the block has none', () => {
    expect(toThisWeekRequest({ heading: 'This week', days: 7, rows: [] }).rows).toEqual([])
  })
})

describe('toWindowRowQuery (#122)', () => {
  it('asks for a row’s source, with its limit kept between 1 and 6', () => {
    expect(toWindowRowQuery({ title: 'a', source: 'all', limit: 3 })).toEqual({
      source: 'all',
      limit: 3,
    })
    expect(toWindowRowQuery({ title: 'a', source: 'official', limit: 40 })).toEqual({
      source: 'official',
      limit: 6,
    })
  })

  it('asks a category row for its category’s id, loaded or not', () => {
    for (const category of [family, family.id]) {
      expect(toWindowRowQuery({ title: 'a', source: 'category', category, limit: 2 })).toEqual({
        source: 'category',
        categoryId: '4',
        limit: 2,
      })
    }
  })

  it('asks nothing of a category row without a category', () => {
    expect(toWindowRowQuery({ title: 'a', source: 'category', category: null, limit: 3 })).toBe(
      null,
    )
  })
})
