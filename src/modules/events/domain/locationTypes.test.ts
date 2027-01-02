import { describe, expect, it } from 'vitest'

import { EVENT_LOCATION_VALUES } from '@/platform/lib'

import { EVENT_LOCATION_TYPES, formatEventLocationType } from './locationTypes'

describe('EVENT_LOCATION_TYPES', () => {
  it('labels every value an event can store, each once', () => {
    expect(EVENT_LOCATION_TYPES.map(({ value }) => value)).toEqual([...EVENT_LOCATION_VALUES])
  })
})

describe('formatEventLocationType', () => {
  it('names the format the way the site shows it', () => {
    expect(formatEventLocationType('in-person')).toBe('In Person')
    expect(formatEventLocationType('virtual')).toBe('Virtual')
    expect(formatEventLocationType('hybrid')).toBe('Hybrid')
  })
})
