import { describe, expect, it } from 'vitest'

import { eventAddress, eventHref, eventsHref, eventsListHref } from './eventsHref'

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

describe('eventHref', () => {
  it('is the event’s own page, whatever its slug', () => {
    expect(eventHref('block-party')).toBe('/events/block-party')
    expect(eventHref('café-night')).toBe('/events/café-night')
    expect(eventHref('home')).toBe('/events/home')
  })
})

describe('the address an event is published at, for a redirect', () => {
  it('is the event’s page', () => {
    expect(eventAddress('block-party')).toBe('/events/block-party')
  })

  it.each([null, '', '//evil.example', '/\\evil.example', '/evil.example', '../admin'])(
    'is nothing for the slug %j, which is not one safe part of an address',
    (slug) => {
      expect(eventAddress(slug)).toBeNull()
    },
  )
})
