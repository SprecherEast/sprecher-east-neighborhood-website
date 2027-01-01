import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { Caller } from '../../domain/caller'
import type { RevisionChanges } from '../../domain/ownersWordPorts'
import { END_NEXT_DAY, LENGTH_UNKNOWN } from '../../domain/revision'
import { deskOf, liveItem, type StubDesk, TITLE } from '../../testing/ownersDesk'
import { draftRevision } from './draftRevision'

/*
 * An event's own fields in a revision, above all its day and times (#1488, #1935): what the `draftRevision` use case asks the
 * events desk to save when the start moves, with or without an end. A start moved alone takes the
 * end with it, so the event keeps its length and never ends before it starts (#1848). The other
 * changes are in `draftRevision.test.ts`; an end before its start is refused by the tool's schema
 * (`cms/tools/draftRevision.test.ts`); the whole call through Payload in
 * `cms/tools/draftRevision.payload.test.ts`.
 */

const OWNER: Caller = { id: '2', scopes: ['read', 'suggest', 'publish'], credential: 'oauth' }

let desk: StubDesk
let posts: StubDesk
const unread = vi.fn()

beforeEach(() => {
  vi.clearAllMocks()
  desk = deskOf(liveItem())
  posts = deskOf(liveItem())
})

const move = (changes: RevisionChanges) =>
  draftRevision(
    { desks: { posts, events: desk }, bodies: { posts: unread, events: unread } },
    OWNER,
    { collection: 'events', id: '7', title: TITLE, changes },
    new Date('2026-12-14T09:00:00.000Z'),
    () => 'block-1',
  )

/** The changes of the one save. */
const savedChanges = () => {
  expect(desk.saveDraft).toHaveBeenCalledOnce()
  expect(posts.saveDraft).not.toHaveBeenCalled()
  return desk.saveDraft.mock.calls[0]?.[1]
}

describe('an event’s day, times, registration link and how people take part', () => {
  it('moves the end with a new start that names no end, keeping the event’s length', async () => {
    await move({ startsAt: '2026-12-27T18:00:00-06:00' })
    expect(savedChanges()).toEqual({
      day: '2026-12-27T00:00:00.000Z',
      timeStart: '6:00 PM',
      timeEnd: '8:00 PM',
    })
    // A start past the stored end never leaves the end before it (#1848)
    desk = deskOf(liveItem())
    await move({ startsAt: '2026-12-20T21:00:00-06:00' })
    expect(savedChanges()).toMatchObject({ timeStart: '9:00 PM', timeEnd: '11:00 PM' })
  })

  it('keeps no end when none is stored', async () => {
    desk = deskOf(liveItem({ timeEnd: null }))
    await move({ startsAt: '2026-12-20T21:00:00-06:00' })
    expect(savedChanges()).toMatchObject({ timeStart: '9:00 PM', timeEnd: null })
  })

  it('refuses an end that would pass midnight, moved or given, and the step it names works', async () => {
    const nextDay = { refused: 'changes', problem: END_NEXT_DAY }
    expect(await move({ startsAt: '2026-12-20T23:00:00-06:00' })).toEqual(nextDay)
    expect(
      await move({ startsAt: '2026-12-20T23:00:00-06:00', endsAt: '2026-12-21T01:00:00-06:00' }),
    ).toEqual(nextDay)
    expect(desk.saveDraft).not.toHaveBeenCalled()
    await move({ startsAt: '2026-12-20T23:00:00-06:00', endsAt: null })
    expect(savedChanges()).toMatchObject({ timeStart: '11:00 PM', timeEnd: null })
    desk = deskOf(liveItem())
    await move({ startsAt: '2026-12-20T22:00:00-06:00', endsAt: '2026-12-20T23:30:00-06:00' })
    expect(savedChanges()).toMatchObject({ timeStart: '10:00 PM', timeEnd: '11:30 PM' })
  })

  it('keeps the length on the site’s clock on a daylight-saving day', async () => {
    desk = deskOf(liveItem({ timeStart: '1:00 AM', timeEnd: '4:00 AM' }))
    await move({ startsAt: '2026-03-08T01:00:00-06:00' })
    expect(savedChanges()).toMatchObject({ timeStart: '1:00 AM', timeEnd: '4:00 AM' })
  })

  it('refuses a new start alone when the stored times can’t tell the event’s length', async () => {
    desk = deskOf(liveItem({ timeStart: 'evening' }))
    expect(await move({ startsAt: '2026-12-20T21:00:00-06:00' })).toEqual({
      refused: 'changes',
      problem: LENGTH_UNKNOWN,
    })
    expect(LENGTH_UNKNOWN).toContain('Send endsAt with startsAt')
    expect(desk.saveDraft).not.toHaveBeenCalled()
    // The step it names works
    await move({ startsAt: '2026-12-20T21:00:00-06:00', endsAt: '2026-12-20T22:00:00-06:00' })
    expect(savedChanges()).toMatchObject({ timeStart: '9:00 PM', timeEnd: '10:00 PM' })
  })

  it('takes the times off an all-day event, and sets the end it is given', async () => {
    await move({ startsAt: '2026-12-27T07:00:00-06:00', allDay: true })
    expect(savedChanges()).toMatchObject({ timeStart: null, timeEnd: null })
    desk = deskOf(liveItem())
    await move({ startsAt: '2026-12-27T18:00:00-06:00', endsAt: '2026-12-27T19:30:00-06:00' })
    expect(savedChanges()).toMatchObject({ timeStart: '6:00 PM', timeEnd: '7:30 PM' })
  })

  it('takes the registration link off', async () => {
    await move({ registrationUrl: null })
    expect(savedChanges()).toEqual({ registrationUrl: null })
  })

  it.each(['in-person', 'virtual', 'hybrid'] as const)(
    'says people take part %s, and changes nothing else (#2256)',
    async (locationType) => {
      await move({ locationType })
      expect(savedChanges()).toEqual({ locationType })
    },
  )
})
