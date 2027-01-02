import { describe, expect, it } from 'vitest'

import type { RichTextValue } from '@/platform/lib'

import { timelineEntriesIn } from './timelinesIn'

/*
 * Every milestone a rich text holds (#2284), wherever an editor can put a timeline: in the text, in
 * a section tab and in a fact tab's panel. The follow-ups list is filled from this, so one missed
 * here is one nobody is reminded of.
 */

const PUBLISHED = '2026-12-20T18:00:00.000Z'

const milestone = (title: string) => ({ date: 'Jan 12', status: 'next', title })
const block = (fields: object) => ({ type: 'block', fields })
const timeline = (...titles: string[]) => ({
  blockType: 'timeline',
  entries: titles.map(milestone),
})
const document = (...children: object[]) =>
  ({ root: { type: 'root', children } }) as unknown as RichTextValue

const titlesIn = (content: RichTextValue | null) =>
  timelineEntriesIn(content, PUBLISHED).map((entry) => entry.title)

describe('the milestones in a rich text', () => {
  it('finds those of every timeline, in reading order', () => {
    const content = document(
      block(timeline('First', 'Second')),
      { type: 'paragraph', children: [{ type: 'text', text: 'Between' }] },
      block(timeline('Third')),
    )
    expect(titlesIn(content)).toEqual(['First', 'Second', 'Third'])
  })

  it('finds those inside section tabs and fact tabs, and fact tabs inside section tabs', () => {
    const facts = (...titles: string[]) =>
      block({ blockType: 'factTabs', tabs: [{ panel: [timeline(...titles)] }, { panel: null }] })
    const content = document(
      facts('In a fact tab'),
      block({
        blockType: 'sectionTabs',
        tabs: [{ panel: document(block(timeline('In a section tab')), facts('In both')) }],
      }),
    )
    expect(titlesIn(content)).toEqual(['In a fact tab', 'In a section tab', 'In both'])
  })

  it('reads each date by the day the item was published, inside tabs too', () => {
    const content = document(
      block({ blockType: 'factTabs', tabs: [{ panel: [timeline('In a fact tab')] }] }),
      block({
        blockType: 'sectionTabs',
        tabs: [{ panel: document(block(timeline('In a section tab'))) }],
      }),
    )
    expect(timelineEntriesIn(content, PUBLISHED).map(({ days }) => days?.until)).toEqual([
      '2027-01-12',
      '2027-01-12',
    ])
  })

  it('finds none in a text without a timeline, or in no text', () => {
    expect(titlesIn(document(block({ blockType: 'steps' }), block({})))).toEqual([])
    expect(titlesIn(null)).toEqual([])
  })
})
