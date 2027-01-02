import { describe, expect, it } from 'vitest'

import { EVENT_LOCATION_VALUES, toEventLocationType } from './eventLocation'

describe('toEventLocationType', () => {
  it('keeps each known value', () => {
    expect(EVENT_LOCATION_VALUES.map(toEventLocationType)).toEqual([
      'in-person',
      'virtual',
      'hybrid',
    ])
  })

  it.each([['online'], [''], [null], [undefined], [1]])('reads %j as none', (value) => {
    expect(toEventLocationType(value)).toBeNull()
  })
})
