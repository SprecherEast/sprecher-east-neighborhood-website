import { describe, expect, it } from 'vitest'

import { describeEventCounts, eventListTitle } from './listingLabels'

describe('describeEventCounts', () => {
  it('names the category and splits the total', () => {
    expect(describeEventCounts('Civic', { upcoming: 4, past: 5 })).toBe(
      'Showing 9 Civic events: 4 upcoming and 5 past',
    )
  })

  it('counts every event without a category', () => {
    expect(describeEventCounts(null, { upcoming: 8, past: 12 })).toBe(
      'Showing all 20 events: 8 upcoming and 12 past',
    )
  })

  it('uses the singular for one event', () => {
    expect(describeEventCounts('Parks', { upcoming: 0, past: 1 })).toBe(
      'Showing 1 Parks event: 0 upcoming and 1 past',
    )
  })
})

describe('eventListTitle', () => {
  it('names the scope, and the category when there is one', () => {
    expect(eventListTitle('upcoming')).toBe('Upcoming Events')
    expect(eventListTitle('past', 'Civic')).toBe('Past Civic Events')
  })
})
