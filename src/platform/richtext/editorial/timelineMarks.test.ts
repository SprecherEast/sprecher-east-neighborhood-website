import { describe, expect, it } from 'vitest'

import { daysOfLabel } from './timelineDates'
import { marksOn } from './timelineMarks'
import type { TimelineStatus } from './timelineStatus'

/*
 * What a neighbor reads beside each date on a given day (#2291). Every label is read as the page reads
 * it, in a post published on Dec 20, 2026.
 */

const PUBLISHED = '2026-12-20'

const on = (today: string, ...entries: [label: string, status: TimelineStatus][]) =>
  marksOn(
    entries.map(([label, status]) => ({ status, days: daysOfLabel(label, PUBLISHED) })),
    today,
  )

describe('a timeline’s marks on a day', () => {
  it('moves from next up to past as its days go by, whatever the editor picked', () => {
    const closures: [string, TimelineStatus][] = [
      ['Dec 24', 'next'],
      ['Dec 31', 'later'],
      ['Jan 18', 'later'],
    ]
    expect(on('2026-12-21', ...closures)).toEqual(['next', 'later', 'later'])
    expect(on('2026-12-25', ...closures)).toEqual(['past', 'next', 'later'])
    expect(on('2027-01-02', ...closures)).toEqual(['past', 'past', 'next'])
    expect(on('2027-08-08', ...closures)).toEqual(['past', 'past', 'past'])
  })

  it('keeps the day itself as next up, and calls it past the day after', () => {
    expect(on('2026-12-24', ['Dec 24', 'next'])).toEqual(['next'])
    expect(on('2026-12-25', ['Dec 24', 'next'])).toEqual(['past'])
  })

  it.each([
    ['December', '2026-12-31', '2027-01-01'],
    ['Jan 4–18', '2027-01-18', '2027-01-19'],
    ['Spring 2027', '2027-05-31', '2027-06-01'],
    ['2027', '2027-12-31', '2028-01-01'],
  ])('calls %s past only after its last day', (label, lastDay, dayAfter) => {
    expect(on(lastDay, [label, 'later'])).toEqual(['next'])
    expect(on(dayAfter, [label, 'later'])).toEqual(['past'])
  })

  it.each(['done', 'cancelled', 'moved'] as const)(
    'never changes what only a person can say: %s',
    (status) => {
      expect(on('2026-12-21', ['Jan 12', status])).toEqual([status])
      expect(on('2027-02-01', ['Jan 12', status])).toEqual([status])
    },
  )

  it('skips a settled date, and one that depends on something, when it picks the next', () => {
    expect(
      on('2027-01-02', ['Jan 5', 'cancelled'], ['Jan 9', 'conditional'], ['Jan 12', 'later']),
    ).toEqual(['cancelled', 'conditional', 'next'])
  })

  it('calls a date that depended on something past once it is over', () => {
    expect(on('2027-01-10', ['Jan 9', 'conditional'])).toEqual(['past'])
  })

  it('waits for the whole of what a milestone comes after', () => {
    expect(on('2027-01-10', ['After January', 'later'])).toEqual(['next'])
    expect(on('2027-02-01', ['After January', 'later'])).toEqual(['begun'])
  })

  it.each(['No sooner than Jan 12', 'Jan 12 until repaired', 'Dec 31 – TBD', 'Dec 2026 – Spring'])(
    'never calls "%s" past, which names no last day',
    (label) => {
      expect(on('2027-08-08', [label, 'later'])[0]).not.toBe('past')
    },
  )

  it('lets what comes first go ahead of something longer already under way', () => {
    const show: [string, TimelineStatus][] = [
      ['Jan 4 – Feb 28', 'later'],
      ['Jan 12', 'next'],
      ['Mar 9', 'later'],
    ]
    expect(on('2027-01-02', ...show)).toEqual(['next', 'later', 'later'])
    expect(on('2027-01-12', ...show)).toEqual(['begun', 'next', 'later'])
    expect(on('2027-01-13', ...show)).toEqual(['next', 'past', 'later'])
    expect(on('2027-03-01', ...show)).toEqual(['past', 'past', 'next'])
  })

  it('never calls something under way later, and still picks one of two that end together', () => {
    expect(on('2027-01-12', ['Jan 12', 'next'], ['Jan 4 – Feb 28', 'later'])).toEqual([
      'next',
      'begun',
    ])
    expect(on('2027-01-12', ['January', 'later'], ['January', 'later'])).toEqual(['next', 'begun'])
  })

  it('gives no word to what has started and names no end', () => {
    expect(on('2027-01-12', ['After Jan 12', 'next'])).toEqual(['next'])
    expect(on('2027-01-13', ['After Jan 12', 'next'], ['Jan 20', 'later'])).toEqual([
      'begun',
      'next',
    ])
    expect(on('2027-01-13', ['After Jan 12', 'conditional'])).toEqual(['conditional'])
  })

  it('keeps the editor’s word where no date can be read', () => {
    expect(on('2027-08-08', ['Not scheduled', 'conditional'], ['2040s', 'later'])).toEqual([
      'conditional',
      'later',
    ])
    expect(on('2027-08-08', ['Show day', 'next'], ['Dec 1, 2027', 'later'])).toEqual([
      'next',
      'later',
    ])
  })

  it('never makes an undated milestone next by itself, and never shows two', () => {
    expect(on('2027-01-02', ['Not set', 'later'], ['Jan 12', 'later'])).toEqual(['later', 'next'])
    expect(on('2027-01-02', ['Jan 12', 'later'], ['Show day', 'next'])).toEqual(['next', 'later'])
  })
})
