import { describe, expect, it } from 'vitest'

import { daysOfLabel } from './timelineDates'

/*
 * The day a timeline's date label means (#2284): the forms editors type, read against the day the
 * post went up, and `null` for a label that names no day, which the follow-ups list then asks
 * someone to look at rather than guess.
 */

const PUBLISHED = '2026-12-20'

describe('the day a timeline’s date label means', () => {
  it.each([
    // One day
    ['Jan 12', '2027-01-12', '2027-01-12'],
    ['Tue, Jan 12', '2027-01-12', '2027-01-12'],
    ['January 12th', '2027-01-12', '2027-01-12'],
    ['Sept. 7', '2027-09-07', '2027-09-07'],
    ['Nov 10, 2026', '2026-11-10', '2026-11-10'],
    ['Jan 12, 6 PM', '2027-01-12', '2027-01-12'],
    ['Jan 12 – 6 PM', '2027-01-12', '2027-01-12'],
    ['Jan 12 at 6:30 PM', '2027-01-12', '2027-01-12'],
    ['Jan 12 – 6–8 PM', '2027-01-12', '2027-01-12'],
    ['Jan 12, 2027, 5:30 to 7 p.m.', '2027-01-12', '2027-01-12'],
    ['By Jan 12', '2027-01-12', '2027-01-12'],
    ['may 12', '2027-05-12', '2027-05-12'],
    // A range is looked at on its last day
    ['Jan 4–18', '2027-01-18', '2027-01-18'],
    ['Jan 4 - 18, 2027', '2027-01-18', '2027-01-18'],
    ['Jan 4 and 19', '2027-01-19', '2027-01-19'],
    ['Dec 24 – Jan 2', '2027-01-02', '2027-01-02'],
    ['Dec 28, 2027 – Jan 3', '2028-01-03', '2028-01-03'],
    ['From Jan 4 to Jan 18', '2027-01-18', '2027-01-18'],
    ['Starts Jan 12, ends Jan 20', '2027-01-20', '2027-01-20'],
    // Words beside a date, or between two, don't take its end away
    ['Mon., Jan. 4 – Fri., Jan. 8', '2027-01-08', '2027-01-08'],
    ['Jan 4 to Sunday, Jan 5', '2027-01-05', '2027-01-05'],
    ['Jan 4 until Sunday, Jan 5', '2027-01-05', '2027-01-05'],
    ['Opens Jan 12 – closes Jan 30', '2027-01-30', '2027-01-30'],
    ['Jan 12 to early February', '2027-01-12', '2027-02-28'],
    ['Jan 12 – Opening day', '2027-01-12', '2027-01-12'],
    ['Closed from Jan 4 to Jan 18', '2027-01-18', '2027-01-18'],
    ['Jan 4, 9 AM through Jan 18, 5 PM', '2027-01-18', '2027-01-18'],
    ['Grand opening, Jan 12', '2027-01-12', '2027-01-12'],
    ['Jan 4–18 – closed', '2027-01-18', '2027-01-18'],
    ['Jan 12, 9 AM to noon', '2027-01-12', '2027-01-12'],
    ['Jan 12 until 3 PM', '2027-01-12', '2027-01-12'],
    ['Dec 24 until noon', '2026-12-24', '2026-12-24'],
    ['Until Jan 12', '2027-01-12', '2027-01-12'],
    ['Winter market, Jan 9', '2027-01-09', '2027-01-09'],
    ['Jan 9 – Winter market', '2027-01-09', '2027-01-09'],
    ['May 3 (spring hours)', '2027-05-03', '2027-05-03'],
    ['Opening weekend Jan 12–13', '2027-01-13', '2027-01-13'],
    // A month, a season and a year are looked at when they start
    ['January 2027', '2027-01-01', '2027-01-31'],
    ['Late January', '2027-01-01', '2027-01-31'],
    ['February', '2027-02-01', '2027-02-28'],
    ['November – February', '2026-11-01', '2027-02-28'],
    ['Jan 12 – March', '2027-01-12', '2027-03-31'],
    ['Spring 2027', '2027-03-01', '2027-05-31'],
    ['Winter 2027', '2027-12-01', '2028-02-29'],
    ['2028', '2028-01-01', '2028-12-31'],
  ])('reads "%s" as %s, over after %s', (label, lookOn, until) => {
    expect(daysOfLabel(label, PUBLISHED)).toMatchObject({ lookOn, until })
  })

  it('never calls a date with no end over', () => {
    expect(daysOfLabel('After Jan 12', PUBLISHED)).toMatchObject({
      lookOn: '2027-01-12',
      until: null,
    })
    for (const label of [
      'Starts Jan 12',
      'The week of Jan 12',
      'Jan 12 onward',
      'Jan 12 – ongoing',
      'Jan 12 and later',
      'Jan 12 until further notice',
      'Jan 12+',
      'Jan 12 & later',
      'No sooner than Jan 12',
      'Not until Jan 12',
      'As early as Jan 12',
      'Jan 12 at the earliest',
      'Jan 12 until repaired',
      'Jan 12 to TBD',
      'Jan 12 – TBD',
      'Jan 12 – present',
      'As of Jan 12',
      // The words may come further on, and the end may be words too
      'Shortly after Jan 12',
      'Expected after Jan 12',
      'Expected no earlier than Jan 12',
      'Closed from Jan 12',
      'Closed since Jan 12',
      'Every Tuesday from Jan 12',
      'Jan 12 to end of year',
      'Jan 12–end of month',
      'Jan 12 to Easter',
      'Jan 12 – when done',
      'Closed from Tue., Jan. 12',
      'Closed since Tuesday, Jan 12',
      'Expected after Tuesday, Jan 12',
      'Jan 12 – until further notice',
      'Jan 12, closed until further notice',
    ]) {
      expect(daysOfLabel(label, PUBLISHED)).toMatchObject({ lookOn: '2027-01-12', until: null })
    }
    for (const label of ['From March 2027', 'Since March', 'March 2027 until repaired']) {
      expect(daysOfLabel(label, PUBLISHED)).toMatchObject({ lookOn: '2027-03-01', until: null })
    }
  })

  it.each([
    ['Jan 12', '2027-01-12'],
    ['Jan 4–18', '2027-01-04'],
    ['January', '2027-01-01'],
    ['Spring 2027', '2027-03-01'],
    ['After January', '2027-01-31'],
  ])('opens "%s" on %s', (label, opens) => {
    expect(daysOfLabel(label, PUBLISHED)?.opens).toBe(opens)
  })

  it('looks once the month, season or year a milestone comes after is over', () => {
    const waits = (label: string) => daysOfLabel(label, PUBLISHED)
    expect(waits('After January')).toMatchObject({ lookOn: '2027-01-31', until: null })
    expect(waits('After spring 2027')).toMatchObject({ lookOn: '2027-05-31', until: null })
    expect(waits('After 2027')).toMatchObject({ lookOn: '2027-12-31', until: null })
  })

  it('takes a date just before the post went up as that year’s, and an older one as next year’s', () => {
    expect(daysOfLabel('Dec 8', PUBLISHED)?.lookOn).toBe('2026-12-08')
    expect(daysOfLabel('Mar 3', PUBLISHED)?.lookOn).toBe('2027-03-03')
    expect(daysOfLabel('Dec 8', '2027-01-02')?.lookOn).toBe('2026-12-08')
  })

  it.each([
    '',
    'Not set',
    'Next Wednesday',
    'Soon',
    'Mayor’s decision',
    'A decision may come',
    'Feb 30',
    // A number it can't place, a list, another way to write a date, or a range that runs backwards
    'Jan 4, 11 and 18',
    'Jan 4, Feb 8 and Mar 8',
    'Jan 12/13',
    'Jan 18–4',
    'March 2027 – January 2027',
    '12 January 2027',
    '2027-01-12',
    '1/12/2027',
    'Spring 2027 – Fall 2027',
    'Spring or summer 2027',
    'Dec 2026 – Spring',
    'Dec 2026 to early spring',
    'Dec 2026 – spring of next year',
    'Winter – March 2027',
    '2027–2028',
    // Two dates that are two things, so neither is guessed to be the one meant
    'Feb 9 (was Jan 5)',
    'Feb 9, moved from Jan 5',
    'Jan 19 (moved from Dec 15)',
    'Mar 9 – sign-up opens Jan 15',
  ])('reads no day in "%s"', (label) => {
    expect(daysOfLabel(label, PUBLISHED)).toBeNull()
  })
})
