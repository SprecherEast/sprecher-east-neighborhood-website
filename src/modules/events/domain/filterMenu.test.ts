import { describe, expect, it } from 'vitest'

import { countByCategory, toEventFilterMenu } from './filterMenu'

// Each event in each listing, as the ids of its categories
const EVENTS = { upcoming: [['3'], ['3', '7'], []], past: [['7'], ['9']] }

describe('countByCategory (#122)', () => {
  it('counts each category’s events in each listing', () => {
    expect(countByCategory(EVENTS)).toEqual(
      new Map([
        ['3', { upcoming: 2, past: 0 }],
        ['7', { upcoming: 1, past: 1 }],
        ['9', { upcoming: 0, past: 1 }],
      ]),
    )
  })
})

describe('toEventFilterMenu (#122)', () => {
  it('offers the categories with events, by title, with their counts and the listing’s', () => {
    const menu = toEventFilterMenu(EVENTS, [
      { id: '7', slug: 'parks', title: 'Parks' },
      { id: '3', slug: 'civic', title: 'Civic' },
      { id: '9', slug: 'arts', title: '' },
    ])

    expect(menu).toEqual({
      all: { upcoming: 3, past: 2 },
      categories: [
        // By the stored title, so an empty one comes first
        { id: '9', slug: 'arts', title: 'Untitled category', counts: { upcoming: 0, past: 1 } },
        { id: '3', slug: 'civic', title: 'Civic', counts: { upcoming: 2, past: 0 } },
        { id: '7', slug: 'parks', title: 'Parks', counts: { upcoming: 1, past: 1 } },
      ],
    })
  })

  it('sorts titles as the database does, character by character', () => {
    const menu = toEventFilterMenu({ upcoming: [['1'], ['2'], ['3']], past: [] }, [
      { id: '1', slug: 'b', title: 'b' },
      { id: '2', slug: 'a', title: 'a' },
      { id: '3', slug: 'z', title: 'Z' },
    ])
    expect(menu.categories.map(({ title }) => title)).toEqual(['Z', 'a', 'b'])
  })

  it('leaves out a category with no events, and one whose slug can’t be a URL', () => {
    const menu = toEventFilterMenu(EVENTS, [
      { id: '3', slug: 'Civic Events', title: 'Civic' },
      { id: '7', slug: 'parks', title: 'Parks' },
      { id: '11', slug: 'unused', title: 'Unused' },
    ])
    expect(menu.categories.map(({ slug }) => slug)).toEqual(['parks'])
  })

  it('has no categories when no event has one', () => {
    expect(toEventFilterMenu({ upcoming: [[]], past: [] }, [])).toEqual({
      all: { upcoming: 1, past: 0 },
      categories: [],
    })
  })
})
