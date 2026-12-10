import { describe, expect, it } from 'vitest'

import { eventsHref, eventsListHref } from './eventsHref'

describe('event listing addresses', () => {
  it('links /events, or a category page', () => {
    expect(eventsHref()).toBe('/events')
    expect(eventsHref(null)).toBe('/events')
    expect(eventsHref('civic')).toBe('/events/category/civic')
  })

  it('keeps the category on the no-JavaScript list pages', () => {
    expect(eventsListHref('past', 2)).toBe('/events/list/past/2')
    expect(eventsListHref('upcoming', 3, 'civic')).toBe('/events/category/civic/list/upcoming/3')
  })
})
