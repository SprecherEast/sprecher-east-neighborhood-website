import { describe, expect, it } from 'vitest'

import { categoryTitle, formatEventCategories } from './categories'

describe('formatEventCategories', () => {
  it('names every category in order', () => {
    expect(
      formatEventCategories([
        { id: '2', title: 'Parks' },
        { id: '5', title: 'Volunteer' },
      ]),
    ).toBe('Parks, Volunteer')
  })

  it('is empty when there are none', () => {
    expect(formatEventCategories([])).toBe('')
  })
})

describe('categoryTitle', () => {
  it('keeps a title, and names an empty one', () => {
    expect(categoryTitle('Parks')).toBe('Parks')
    expect(categoryTitle('')).toBe('Untitled category')
    expect(categoryTitle(null)).toBe('Untitled category')
  })
})
