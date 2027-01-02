import { describe, expect, it } from 'vitest'

import { block, p, root } from '@/platform/lib/lexicalNodes'

import { setBillRatesIn } from './billRates'

/*
 * The rates of one year of the tax bill in a live post (#2285): only that year's named rates and
 * sources change, every other node is the same object, and anything that can't be told apart, or
 * would change nothing, is refused with its reason.
 */

const COUNTY = { label: 'Dane County budget', url: 'https://example.org/county' }
const COLLEGE = { label: 'Madison College levy', url: 'https://example.org/college' }

const row = (year: number, extra: Record<string, unknown> = {}) => ({
  id: `y${year}`,
  year,
  label: `${year} rates`,
  averageHome: 500000,
  city: 7,
  linkLabel: 'City tax detail',
  linkUrl: 'https://example.org/city',
  ...extra,
})
const bill = (...years: unknown[]) => ({
  id: 'bill-1',
  blockType: 'billShare',
  intro: 'Based on an average home.',
  years,
  notes: [{ id: 'n1', showWhen: 'always', text: 'An estimate.' }],
})
/** A post whose bill sits where editors put it: in the panel of a tab. */
const post = (...panel: unknown[]) =>
  root([
    p('The budget is adopted.'),
    block('tabs-1', {
      blockType: 'factTabs',
      tabs: [
        { id: 't1', label: 'Services', panel: [{ id: 'c1', blockType: 'chart', title: 'Costs' }] },
        { id: 't2', label: 'Your share', panel },
      ],
    }),
  ])

let made = 0
const newId = () => `new-${++made}`

const set = (content: unknown, change: Parameters<typeof setBillRatesIn>[1]) => {
  made = 0
  return setBillRatesIn(content, change, newId)
}
const changedIn = (...args: Parameters<typeof set>) => {
  const answer = set(...args)
  if ('problem' in answer) throw new Error(answer.problem)
  return answer.content
}

describe('setBillRatesIn', () => {
  it('takes off the note that marks the year as not final, and keeps it when not asked', () => {
    const content = post(bill(row(2026), row(2027, { note: 'proposed' })))
    const kept = post(bill(row(2026), row(2027, { note: 'proposed', schools: 9 })))
    expect(changedIn(content, { year: 2027, schools: 9 })).toEqual(kept)
    const cleared = post(bill(row(2026), row(2027, { note: null })))
    expect(changedIn(content, { year: 2027, note: null })).toEqual(cleared)
  })

  it('refuses a call that only takes off a note the year does not have', () => {
    expect(set(post(bill(row(2027))), { year: 2027, note: null })).toEqual({
      problem: 'Nothing was changed: the tax bill already has these rates and sources for 2027.',
    })
  })

  it('sets the named rates and sources of that year, and nothing else', () => {
    const content = post(bill(row(2026, { county: 2.4 }), row(2027)))
    const before = structuredClone(content)
    const after = changedIn(content, {
      year: 2027,
      schools: 8.9,
      county: 2.3,
      sources: [COUNTY, COLLEGE],
    })
    expect(after).toEqual(
      post(
        bill(
          row(2026, { county: 2.4 }),
          row(2027, {
            schools: 8.9,
            county: 2.3,
            sources: [
              { id: 'new-1', linkLabel: COUNTY.label, linkUrl: COUNTY.url },
              { id: 'new-2', linkLabel: COLLEGE.label, linkUrl: COLLEGE.url },
            ],
          }),
        ),
      ),
    )
    // The input is never changed, and a node that held no change is the same object
    expect(content).toEqual(before)
    expect((after as typeof content).root.children[0]).toBe(content.root.children[0])
  })

  it('finds a bill that is a block of the text itself', () => {
    const content = root([block('b1', bill(row(2027)))])
    expect(changedIn(content, { year: 2027, city: 6.9 })).toEqual(
      root([block('b1', bill(row(2027, { city: 6.9 })))]),
    )
  })

  it('leaves the sources as they are when only rates are named, and the other way round', () => {
    const stored = [{ id: 's1', linkLabel: COUNTY.label, linkUrl: COUNTY.url }]
    const content = post(bill(row(2027, { sources: stored })))
    expect(changedIn(content, { year: 2027, matc: 0.6 })).toEqual(
      post(bill(row(2027, { sources: stored, matc: 0.6 }))),
    )
    expect(changedIn(content, { year: 2027, sources: [COLLEGE] })).toEqual(
      post(
        bill(
          row(2027, {
            sources: [{ id: 'new-1', linkLabel: COLLEGE.label, linkUrl: COLLEGE.url }],
          }),
        ),
      ),
    )
  })

  it('keeps the stored rows of sources that are already these', () => {
    const stored = [{ id: 's1', linkLabel: COUNTY.label, linkUrl: COUNTY.url }]
    const content = post(bill(row(2027, { sources: stored })))
    expect(changedIn(content, { year: 2027, city: 6.9, sources: [COUNTY] })).toEqual(
      post(bill(row(2027, { city: 6.9, sources: stored }))),
    )
  })

  it.each([
    ['a text with no tax bill', post({ id: 'c2', blockType: 'chart' }), 'no tax bill'],
    ['an empty text', null, 'no tax bill'],
    ['two bills', post(bill(row(2027)), bill(row(2027))), 'more than one tax bill'],
    ['a year the bill does not have', post(bill(row(2026))), 'no row for 2027'],
    ['a bill with no years', post(bill()), 'no row for 2027'],
    ['a year that is there twice', post(bill(row(2027), row(2027))), 'more than one row for 2027'],
  ])('refuses %s', (_, content, words) => {
    const answer = set(content, { year: 2027, city: 6.9 })
    expect('problem' in answer && answer.problem).toMatch(/^Nothing was changed: /)
    expect('problem' in answer && answer.problem).toContain(words)
  })

  it('refuses a call that would change nothing', () => {
    const stored = [{ id: 's1', linkLabel: COUNTY.label, linkUrl: COUNTY.url }]
    const content = post(bill(row(2027, { sources: stored })))
    expect(set(content, { year: 2027, city: 7, sources: [COUNTY] })).toEqual({
      problem: 'Nothing was changed: the tax bill already has these rates and sources for 2027.',
    })
  })
})
