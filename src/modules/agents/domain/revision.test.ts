import { describe, expect, it } from 'vitest'

import { picturesDecision } from './pictures'
import { ON_REQUEST_PREFIX } from './publishOnRequest'
import {
  canPublishRevision,
  canRevise,
  clockMinutes,
  END_NEXT_DAY,
  followsOld,
  hasPendingRevision,
  LENGTH_UNKNOWN,
  lostFromText,
  movedEnd,
  REVISION_PREFIX,
  revisionDecision,
  revisionPublishedDecision,
  type RevisionState,
} from './revision'

const AT = new Date('2026-12-11T15:00:00.000Z')
const drafted = revisionDecision(7, AT, ['registrationUrl'])

/** A live item with nothing pending: its latest version is the live one. */
const live: RevisionState = {
  liveStatus: 'published',
  latestStatus: 'published',
  liveTitle: 'Data center talk',
  moderationStatus: null,
  title: 'Data center talk',
  publishDecision: null,
  previousDecision: null,
  previousVersionKnown: true,
}

/** The same item with a revision this tool drafted as its latest save. */
const pending: RevisionState = {
  ...live,
  latestStatus: 'draft',
  title: 'Data center talk (new link)',
  publishDecision: drafted,
  previousDecision: null,
}

describe('the revision decision', () => {
  it('names the agent account, the time and the fields changed', () => {
    expect(drafted).toBe(
      `${REVISION_PREFIX} (agent account 7, 2026-12-11T15:00:00.000Z): registrationUrl.`,
    )
  })

  it('never reads as a publish on request, so unpublishItem never takes a revision back', () => {
    expect(revisionPublishedDecision(7, AT).startsWith(ON_REQUEST_PREFIX)).toBe(false)
  })
})

describe('canRevise', () => {
  it('allows a live item named by its live title, with nothing pending', () => {
    expect(canRevise(live, 'Data center talk')).toBe(true)
    expect(canRevise(live, '  Data center talk ')).toBe(true)
  })

  it('refuses a title that is not exactly the live one', () => {
    expect(canRevise(live, 'Data center talk!')).toBe(false)
    expect(canRevise(pending, 'Data center talk (new link)')).toBe(false)
  })

  it('refuses an item with nothing live, or none at all', () => {
    expect(
      canRevise({ ...live, liveStatus: 'draft', latestStatus: 'draft' }, live.title as string),
    ).toBe(false)
    expect(canRevise(null, 'Data center talk')).toBe(false)
  })

  it('builds on its own pending revision', () => {
    expect(canRevise(pending, 'Data center talk')).toBe(true)
  })

  it('refuses when someone else saved a draft over the live item', () => {
    const staffDraft = { ...live, latestStatus: 'draft', publishDecision: null }
    expect(canRevise(staffDraft, 'Data center talk')).toBe(false)
  })

  it('refuses when someone saved after the revision: the record carried forward unchanged', () => {
    const savedSince = { ...pending, previousDecision: drafted }
    expect(canRevise(savedSince, 'Data center talk')).toBe(false)
  })

  it('refuses when the version history could not be read', () => {
    expect(canRevise({ ...pending, previousVersionKnown: false }, 'Data center talk')).toBe(false)
  })
})

describe('hasPendingRevision', () => {
  it('counts pictures set on the revision as part of it', () => {
    const pictures = picturesDecision(7, AT, ['door-creek-rentals'])
    const state = {
      ...pending,
      publishDecision: `${drafted}\n${pictures}`,
      previousDecision: drafted,
    }
    expect(hasPendingRevision(state)).toBe(true)
  })

  it('never counts a held suggestion, which has nothing live', () => {
    expect(hasPendingRevision({ ...pending, liveStatus: 'draft' })).toBe(false)
  })

  it('ends once the revision is published', () => {
    const published = `${drafted}\n${revisionPublishedDecision(7, AT)}`
    expect(
      hasPendingRevision({ ...pending, latestStatus: 'published', publishDecision: published }),
    ).toBe(false)
  })
})

describe('canPublishRevision', () => {
  it('publishes the pending revision named by its own title', () => {
    expect(canPublishRevision(pending, 'Data center talk (new link)')).toBe(true)
  })

  it('refuses the live title once the revision changed it, and an item with nothing pending', () => {
    expect(canPublishRevision(pending, 'Data center talk')).toBe(false)
    expect(canPublishRevision(live, 'Data center talk')).toBe(false)
  })
})

const text = (...children: unknown[]) => ({ root: { type: 'root', children } })
const paragraph = (words: string) => ({
  type: 'paragraph',
  children: [{ type: 'text', text: words }],
})
const chart = { type: 'block', fields: { blockType: 'chart', id: 'a' } }
const placed = { type: 'block', fields: { blockType: 'mediaBlock', blockName: 'picture: rink' } }
const staffPicture = { type: 'upload', value: 3 }

describe('lostFromText', () => {
  it('finds nothing lost when the old text was only words', () => {
    expect(lostFromText(text(paragraph('Old.')), text(paragraph('New.')))).toEqual([])
  })

  it('names a block or a picture the new text leaves out', () => {
    const before = text(paragraph('Old.'), chart, { type: 'list', children: [staffPicture] })
    expect(lostFromText(before, text(paragraph('New.')))).toEqual(['a chart', 'a picture'])
  })

  it('keeps a block the new text has again', () => {
    expect(lostFromText(text(chart), text(paragraph('New.'), chart))).toEqual([])
  })

  it('counts a library picture as kept when the new text marks its place', () => {
    expect(lostFromText(text(placed), text(paragraph('[picture: rink]')))).toEqual([])
    expect(lostFromText(text(placed), text(paragraph('New.')))).toEqual(['the picture rink'])
  })

  it('reads an unreadable old text as holding nothing', () => {
    expect(lostFromText(null, text(paragraph('New.')))).toEqual([])
  })

  it('counts a library picture shown twice as kept once, as setPictures now places it (#1848)', () => {
    // An older setPictures placed a picture at every line that asked for it
    const before = text(placed, paragraph('Middle.'), placed)
    expect(lostFromText(before, text(placed, paragraph('Middle.')))).toEqual([])
    expect(lostFromText(before, text(paragraph('[picture: rink]')))).toEqual([])
    expect(lostFromText(before, text(paragraph('New.')))).toEqual(['the picture rink'])
    // Uploads and blocks still count each one
    expect(lostFromText(text(chart, chart), text(chart))).toEqual(['a chart'])
  })
})

describe('followsOld', () => {
  it('keeps a search or preview text in step when it was empty or the same as the old text', () => {
    expect(followsOld(null, 'Old title')).toBe(true)
    expect(followsOld('', 'Old title')).toBe(true)
    expect(followsOld(' Old title ', 'Old title')).toBe(true)
  })

  it('leaves one staff wrote on purpose', () => {
    expect(followsOld('A title for search', 'Old title')).toBe(false)
  })
})

describe('clockMinutes', () => {
  it.each([
    ['6:00 PM', 18 * 60],
    ['6:00\u202fPM', 18 * 60],
    ['6 pm', 18 * 60],
    ['12:30 AM', 30],
    ['12:15 p.m.', 12 * 60 + 15],
    ['18:45', 18 * 60 + 45],
    [' 9:05 AM ', 9 * 60 + 5],
  ])('reads %j as minutes after midnight', (time, minutes) => {
    expect(clockMinutes(time)).toBe(minutes)
  })

  it.each([['noon'], ['13:00 PM'], ['24:00'], ['6:60 PM'], [''], [null], [18]])(
    'reads nothing from %j',
    (time) => {
      expect(clockMinutes(time)).toBeNull()
    },
  )
})

describe('movedEnd (#1848)', () => {
  const stored = { timeStart: '6:00 PM', timeEnd: '8:00 PM' }
  const ZONE = 'America/Chicago'
  /** The minutes after midnight of the end a move gives, or its refusal. */
  const endOf = (startsAt: string, times: { timeStart: unknown; timeEnd: unknown }) => {
    const moved = movedEnd(startsAt, times, ZONE)
    if ('refusal' in moved) return moved.refusal
    return moved.timeEnd === null ? null : clockMinutes(moved.timeEnd)
  }

  it('moves the end with the start, so the event keeps its length', () => {
    expect(endOf('2026-12-27T21:00:00-06:00', stored)).toBe(23 * 60)
    expect(endOf('2026-12-27T17:30:00-06:00', stored)).toBe(19 * 60 + 30)
    // A start in another offset is read on the site's clock
    expect(endOf('2026-12-28T00:00:00Z', stored)).toBe(20 * 60)
  })

  it('keeps no end when none is stored', () => {
    expect(
      movedEnd('2026-12-27T21:00:00-06:00', { timeStart: '6:00 PM', timeEnd: null }, ZONE),
    ).toEqual({
      timeEnd: null,
    })
    expect(movedEnd('2026-12-27T21:00:00-06:00', { timeStart: null, timeEnd: ' ' }, ZONE)).toEqual({
      timeEnd: null,
    })
  })

  it('refuses an end the move takes past midnight, since an event has one date', () => {
    expect(endOf('2026-12-27T23:00:00-06:00', stored)).toBe(END_NEXT_DAY)
    expect(endOf('2026-12-27T22:00:00-06:00', stored)).toBe(END_NEXT_DAY)
    expect(endOf('2026-12-27T21:59:00-06:00', stored)).toBe(23 * 60 + 59)
    expect(END_NEXT_DAY).toMatch(/^Nothing was changed/)
    expect(END_NEXT_DAY).toContain('endsAt')
  })

  it('keeps the length on the clock across a daylight-saving change', () => {
    const night = { timeStart: '1:00 AM', timeEnd: '4:00 AM' }
    // Clocks spring forward at 2 AM on 2026-03-08 and fall back at 2 AM on 2026-11-01
    expect(endOf('2026-03-08T01:00:00-06:00', night)).toBe(4 * 60)
    expect(endOf('2026-11-01T01:00:00-05:00', night)).toBe(4 * 60)
  })

  it.each([
    ['a start it cannot read', { timeStart: 'evening', timeEnd: '8:00 PM' }],
    ['no start', { timeStart: null, timeEnd: '8:00 PM' }],
    ['an end it cannot read', { timeStart: '6:00 PM', timeEnd: 'late' }],
    ['an end before the start', { timeStart: '8:00 PM', timeEnd: '6:00 PM' }],
    ['an end at the start', { timeStart: '8:00 PM', timeEnd: '8:00 PM' }],
  ])('can’t tell the length from %s', (_, times) => {
    expect(endOf('2026-12-27T21:00:00-06:00', times)).toBe(LENGTH_UNKNOWN)
  })
})
