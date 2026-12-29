import { describe, expect, it } from 'vitest'

import { isCurrentOn, isNewsShelf, shelfOn, toDay } from './current'

/*
 * "Current until" (#1817): an optional last day a post is current. `today` is the site-timezone
 * date as midnight UTC (`startOfToday()`), as the composition root reads it.
 */

const DEC_8 = '2026-12-08T00:00:00.000Z'
const DEC_9 = '2026-12-09T00:00:00.000Z'

describe('the stored day', () => {
  it('is the day the editor picked (#1817), or none', () => {
    // The admin's day-only picker saves noon UTC on that day; an agent may send midnight
    for (const stored of ['2026-12-08T12:00:00.000Z', '2026-12-08T00:00:00.000Z']) {
      expect(toDay(stored)).toBe('2026-12-08')
    }
    for (const empty of [null, undefined, '']) expect(toDay(empty)).toBeNull()
  })
})

describe('a post current on a given day', () => {
  it('is current with no date, whatever the day', () => {
    expect(isCurrentOn(null, DEC_8)).toBe(true)
    expect(shelfOn(null, '2099-01-01T00:00:00.000Z')).toBe('current')
  })

  it('is current through the day it is set to', () => {
    expect(isCurrentOn('2026-12-08', DEC_8)).toBe(true)
    expect(isCurrentOn('2026-12-09', DEC_8)).toBe(true)
    expect(shelfOn('2026-12-08', DEC_8)).toBe('current')
  })

  it('is past from the next day on', () => {
    expect(isCurrentOn('2026-12-08', DEC_9)).toBe(false)
    expect(isCurrentOn('2026-12-07', DEC_9)).toBe(false)
    expect(shelfOn('2026-12-08', DEC_9)).toBe('past')
  })

  it('reads the day in the site’s time zone, so it stays current until midnight in Madison', () => {
    // 11:30 PM on Dec 8 in Madison is already Dec 9 in UTC, but `today` is still Dec 8 there
    const lateEveningInMadison = DEC_8
    expect(isCurrentOn('2026-12-08', lateEveningInMadison)).toBe(true)
  })
})

describe('a shelf named in a request', () => {
  it('is the News list or Past news, and nothing else', () => {
    expect(isNewsShelf('current')).toBe(true)
    expect(isNewsShelf('past')).toBe(true)
    for (const value of ['upcoming', '', null, 1, { shelf: 'past' }]) {
      expect(isNewsShelf(value)).toBe(false)
    }
  })
})
