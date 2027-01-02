import { describe, expect, it } from 'vitest'

import { toBillShareProps, type StoredBillShare } from './billShare'
import {
  DEFAULT_BILL_NOTES,
  DEFAULT_BILL_RATES,
  DEFAULT_BILL_ROW_TITLES,
} from './billShareDefaults'
import { NOTE_CONDITIONS } from './billShareNotes'

const stored = (years: Record<string, unknown>[], intro = 'Based on the City’s average home.') =>
  ({ intro, years }) as unknown as StoredBillShare

const year = (extra: Record<string, unknown> = {}) => ({
  year: 2026,
  label: '2026 rates',
  averageHome: 481300,
  schools: 8.6814,
  county: 2.3564,
  matc: 0.6153,
  city: 7.0141,
  linkLabel: 'City tax detail',
  linkUrl: 'https://example.org/tax',
  ...extra,
})

describe('toBillShareProps', () => {
  it('reads each year’s average home, rates and source link', () => {
    const { intro, years } = toBillShareProps(stored([year()]))
    expect(intro).toBe('Based on the City’s average home.')
    expect(years).toHaveLength(1)
    expect(years[0]).toMatchObject({
      year: 2026,
      label: '2026 rates',
      averageHome: 481300,
      rates: { schools: 8.6814, county: 2.3564, matc: 0.6153, city: 7.0141 },
      source: { label: 'City tax detail', href: 'https://example.org/tax' },
    })
  })

  it('reads a year’s further sources in their order, without one whose address is not a link (#2285)', () => {
    const { years } = toBillShareProps(
      stored([
        year({
          sources: [
            { linkLabel: 'County budget', linkUrl: 'https://example.org/county' },
            { linkLabel: 'Bad', linkUrl: 'javascript:x' },
            { linkLabel: 'Our note', linkUrl: '/contact' },
          ],
        }),
        year({ year: 2027 }),
      ]),
    )
    expect(years[0]?.sources).toMatchObject([
      { label: 'County budget', href: 'https://example.org/county' },
      { label: 'Our note', href: '/contact' },
    ])
    expect(years[1]?.sources).toEqual([])
  })

  it('reads a year’s note for under its switch, and none when it is empty', () => {
    const { years } = toBillShareProps(
      stored([year({ note: ' proposed ' }), year({ year: 2027, note: '  ' })]),
    )
    expect(years[0]?.note).toBe('proposed')
    expect(years[1]?.note).toBe('')
  })

  it('leaves a rate that is empty out, so the picture says it is not set', () => {
    const { years } = toBillShareProps(
      stored([year({ year: 2027, schools: null, county: undefined, matc: 0, city: 6.93 })]),
    )
    expect(years[0]?.rates).toEqual({ city: 6.93 })
  })

  it('drops a year with no average home or no year, and a bad link', () => {
    const { years } = toBillShareProps(
      stored([year({ averageHome: 0 }), year({ year: null }), year({ linkUrl: 'javascript:x' })]),
    )
    expect(years).toHaveLength(1)
    expect(years[0]?.source).toBeNull()
  })

  it('has no years when nothing is stored', () => {
    expect(toBillShareProps({}).years).toEqual([])
  })
})

describe('toBillShareProps: the row titles and notes are the block’s (#1158)', () => {
  const block = (extra: Record<string, unknown>) =>
    ({ ...stored([year()]), ...extra }) as unknown as StoredBillShare

  it('reads the editor’s titles and notes, in their order, with each note’s condition and link', () => {
    const { rows, notes } = toBillShareProps(
      block({
        rows: {
          breakdown: 'Where it goes',
          differ: 'Why it may differ',
          sources: 'Where we looked',
        },
        notes: [
          { showWhen: 'earlierYears', text: 'Earlier: {years}.' },
          {
            showWhen: 'always',
            text: 'Please {link}.',
            linkLabel: 'write us',
            linkUrl: '/contact',
          },
        ],
      }),
    )
    expect(rows).toEqual({
      breakdown: 'Where it goes',
      differ: 'Why it may differ',
      sources: 'Where we looked',
    })
    expect(notes).toEqual([
      { when: 'earlierYears', text: 'Earlier: {years}.', link: null },
      {
        when: 'always',
        text: 'Please {link}.',
        link: expect.objectContaining({ label: 'write us', href: '/contact' }),
      },
    ])
  })

  it('leaves out a note with no words, and reads an unknown condition as "always"', () => {
    const { notes } = toBillShareProps(
      block({
        notes: [
          { showWhen: 'always', text: '   ' },
          { showWhen: 'sometimes', text: 'Kept.' },
        ],
      }),
    )
    expect(notes).toEqual([{ when: 'always', text: 'Kept.', link: null }])
  })

  it('shows the starting titles and notes for a block stored before they were fields', () => {
    const { rows, notes } = toBillShareProps(stored([year()]))
    expect(rows).toEqual(DEFAULT_BILL_ROW_TITLES)
    expect(notes.map((note) => note.text)).toEqual(DEFAULT_BILL_NOTES.map((note) => note.text))
    expect(notes.at(-1)?.link).toMatchObject({ label: 'send us a note', href: '/contact' })
  })

  it('shows no notes when the editor emptied the list, and a starting title for a blank one', () => {
    const { rows, notes } = toBillShareProps(block({ notes: [], rows: { differ: '  ' } }))
    expect(notes).toEqual([])
    expect(rows.differ).toBe(DEFAULT_BILL_ROW_TITLES.differ)
  })

  it('has a note for every condition the editor can pick', () => {
    expect(new Set(DEFAULT_BILL_NOTES.map((note) => note.showWhen))).toEqual(
      new Set(NOTE_CONDITIONS),
    )
  })
})

describe('toBillShareProps: the rates panel’s text is the block’s (#1351)', () => {
  const block = (rates: unknown) => ({ ...stored([year()]), rates }) as unknown as StoredBillShare

  it('reads the editor’s title', () => {
    expect(toBillShareProps(block({ title: 'Rates' })).rates).toEqual({
      title: 'Rates',
      carriedTitle: DEFAULT_BILL_RATES.carriedTitle,
    })
  })

  it('reads the title for a year that carries rates over, and starts without one', () => {
    expect(
      toBillShareProps(block({ title: 'Rates', carriedTitle: 'City rate {year}' })).rates
        .carriedTitle,
    ).toBe('City rate {year}')
    expect(toBillShareProps(block({ title: 'Rates' })).rates.carriedTitle).toBe('{year} city rate')
  })

  it('starts a block stored before the fields with the starting title', () => {
    expect(toBillShareProps(stored([year()])).rates).toEqual(DEFAULT_BILL_RATES)
  })

  it('gives a blank title its starting one', () => {
    expect(toBillShareProps(block({ title: '  ', carriedTitle: ' ' })).rates).toEqual(
      DEFAULT_BILL_RATES,
    )
  })

  it('says a stored note in the carried-rates toast, and an emptied one turns that toast off (#1380)', () => {
    expect(
      toBillShareProps(block({ title: 'Rates', note: 'Wait for {year}.' })).toasts.ratesCarried
        ?.message,
    ).toBe('Wait for {year}.')
    expect(toBillShareProps(block({ title: 'Rates', note: '' })).toasts.ratesCarried).toBeNull()
  })
})

describe('toBillShareProps: the toasts are the block’s (#1379)', () => {
  it('hands the page every toast, by id, from the editor’s rows', () => {
    const props = toBillShareProps({
      ...stored([year()]),
      toasts: [
        { toast: 'ratesCarried', tone: 'warning', ending: 'close', message: 'Wait for {year}.' },
      ],
    } as unknown as StoredBillShare)
    expect(props.toasts.ratesCarried).toMatchObject({ tone: 'warning', ending: 'close' })
    // Its row is not in the list the editor kept: it is off
    expect(props.toasts.ratesOwn).toBeNull()
  })

  it('starts a block stored before the toasts were fields with the starting ones', () => {
    const { toasts } = toBillShareProps(stored([year()]))
    expect(toasts.ratesCarried?.message).toContain('{year}')
    expect(toasts.ratesOwn).toBeNull()
  })
})
