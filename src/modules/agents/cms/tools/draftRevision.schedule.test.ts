import { beforeEach, describe, expect, it, vi } from 'vitest'

import { END_NEXT_DAY, LENGTH_UNKNOWN } from '../../domain/revision'
import type * as scopes from '../scopes'
import {
  deskOf,
  liveItem,
  reachOf,
  requestOf,
  type StubDesk,
  TITLE,
} from '../../testing/ownersDesk'
import { draftRevision, draftRevisionTool } from './draftRevision'

/*
 * An event's day and times in a revision (#1488): what `draftRevision` asks the review desk to
 * save when the start moves, with or without an end. A start moved alone takes the end with it,
 * so the event keeps its length and never ends before it starts (#1848). The other changes are in
 * `draftRevision.test.ts`; the whole call through Payload in `draftRevision.payload.test.ts`.
 */

vi.mock('../scopes', async (importOriginal) => ({
  ...(await importOriginal<typeof scopes>()),
  scopesOfRequest: vi.fn(() => ['read', 'suggest', 'publish']),
  credentialOfRequest: vi.fn(() => 'oauth'),
}))

let desk: StubDesk
const unread = vi.fn()

beforeEach(() => {
  vi.clearAllMocks()
  desk = deskOf(liveItem())
})

const reach = () => ({
  desks: reachOf(desk),
  bodies: { posts: () => unread, events: () => unread },
})

const move = (changes: object) =>
  draftRevision(
    requestOf(),
    { collection: 'events', id: 7, title: TITLE, changes } as Parameters<typeof draftRevision>[1],
    reach(),
  )

/** The changes of the one save. */
const savedChanges = () => {
  expect(desk.saveDraft).toHaveBeenCalledOnce()
  return desk.saveDraft.mock.calls[0]?.[1]
}

describe('an event’s day, times and registration link', () => {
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
    await expect(move({ startsAt: '2026-12-20T23:00:00-06:00' })).rejects.toMatchObject({
      message: END_NEXT_DAY,
      status: 400,
    })
    await expect(
      move({ startsAt: '2026-12-20T23:00:00-06:00', endsAt: '2026-12-21T01:00:00-06:00' }),
    ).rejects.toMatchObject({ message: END_NEXT_DAY })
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
    await expect(move({ startsAt: '2026-12-20T21:00:00-06:00' })).rejects.toMatchObject({
      message: LENGTH_UNKNOWN,
      status: 400,
    })
    expect(LENGTH_UNKNOWN).toContain('Send endsAt with startsAt')
    expect(desk.saveDraft).not.toHaveBeenCalled()
    // The step it names works
    await move({ startsAt: '2026-12-20T21:00:00-06:00', endsAt: '2026-12-20T22:00:00-06:00' })
    expect(savedChanges()).toMatchObject({ timeStart: '9:00 PM', timeEnd: '10:00 PM' })
  })

  it('refuses an end that comes before its start, before the desk reads anything', async () => {
    const tool = draftRevisionTool(reach())
    const args = {
      collection: 'events',
      id: 7,
      title: TITLE,
      changes: { startsAt: '2026-12-20T21:00:00-06:00', endsAt: '2026-12-20T20:00:00-06:00' },
    }
    await expect(tool.handler(args, requestOf())).rejects.toThrow('endsAt must come after startsAt')
    expect(desk.read).not.toHaveBeenCalled()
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
})
