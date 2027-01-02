import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { PublishedTimeline } from '@/platform/lib/publishedTimeline'

import type { Caller } from '../../domain/caller'
import type { NewFollowUp } from '../../domain/followUps'
import type { Scope } from '../../domain/scopes'
import { inMemoryFollowUps } from '../../testing/inMemoryFollowUps'
import { followUpFlows, followUpUpkeep } from './followUpFlows'

/*
 * The follow-ups list's use cases (#2284): who may read and save it, a save that checks every
 * entry first and never keeps the same one twice, and the hourly match with the timelines, which
 * keeps what someone handled, lets nothing go when a read fails, and lets one bad row stop no other.
 */

const NOW = new Date('2027-01-12T15:00:00.000Z')
const clock = () => ({ now: NOW, today: '2027-01-12' })
const POST = { collection: 'posts', id: '7' } as const
const DRAFT = { collection: 'posts', id: '8' } as const

const callerWith = (...scopes: Scope[]): Caller => ({ id: '2', scopes, credential: 'key' })
const SCOUT = callerWith('read', 'suggest')

const rates = (extra: Partial<NewFollowUp> = {}) => ({
  id: null,
  check: 'Are the 2028 rates out?',
  lookAt: 'https://city.example/rates',
  nextLook: '2027-12-01',
  expected: 'Early December',
  item: POST,
  note: null,
  ...extra,
})

let store: ReturnType<typeof inMemoryFollowUps>
beforeEach(() => {
  store = inMemoryFollowUps([
    { ...POST, title: 'Road work', path: '/posts/road-work', published: true },
    { ...DRAFT, title: 'Hidden', path: '/posts/hidden', published: false },
  ])
})
const flows = () => followUpFlows(store, clock)

describe('who may use the list', () => {
  it.each([
    ['no caller', null],
    ['one without suggest', callerWith('read', 'publish', 'runs', 'review')],
  ])('refuses %s, and keeps nothing', async (_who, caller) => {
    expect(await flows().findFollowUps(caller)).toBeNull()
    expect(await flows().saveFollowUps(caller, [rates()])).toEqual({
      refused: 'not-allowed',
      entry: 0,
    })
    expect(store.rows).toEqual([])
  })

  it('gives the scout what is open today, with the day it is read on', async () => {
    await flows().saveFollowUps(SCOUT, [rates({ nextLook: '2027-01-12' })])
    const list = await flows().findFollowUps(SCOUT)
    expect(list?.today).toBe('2027-01-12')
    expect(list?.items).toMatchObject([
      { check: 'Are the 2028 rates out?', due: true, fromTimeline: false, passed: false },
    ])
  })
})

describe('a save', () => {
  it('keeps every entry, answered in the order sent', async () => {
    const first = await flows().saveFollowUps(SCOUT, [rates(), rates({ check: 'Another?' })])
    expect(first).toEqual({
      saved: [
        { status: 'added', id: '1' },
        { status: 'added', id: '2' },
      ],
    })
    const look = { id: '1', nextLook: '2027-12-08', note: 'Not yet.' }
    expect(await flows().saveFollowUps(SCOUT, [look])).toEqual({
      saved: [{ status: 'updated', id: '1' }],
    })
    expect(store.rows[0]).toMatchObject({
      nextLook: '2027-12-08',
      note: 'Not yet.',
      expected: 'Early December',
      lastLookedAt: NOW.toISOString(),
    })
  })

  it('keeps the same one once, sent twice in a call or again later', async () => {
    const again = rates({ check: ' are the 2028  rates out?' })
    expect(await flows().saveFollowUps(SCOUT, [rates(), again])).toEqual({
      saved: [
        { status: 'added', id: '1' },
        { status: 'already-listed', id: '1' },
      ],
    })
    expect(await flows().saveFollowUps(SCOUT, [rates()])).toEqual({
      saved: [{ status: 'already-listed', id: '1' }],
    })
    expect(store.rows).toHaveLength(1)
  })

  it('adds it anew once the earlier one is handled, as next year’s is', async () => {
    await flows().saveFollowUps(SCOUT, [rates()])
    await flows().saveFollowUps(SCOUT, [{ id: '1', status: 'handled' }])
    expect(await flows().saveFollowUps(SCOUT, [rates()])).toEqual({
      saved: [{ status: 'added', id: '2' }],
    })
  })

  it('handles this year’s and adds next year’s in one call', async () => {
    await flows().saveFollowUps(SCOUT, [rates()])
    expect(
      await flows().saveFollowUps(SCOUT, [
        { id: '1', status: 'handled' },
        rates({ nextLook: '2028-12-01' }),
      ]),
    ).toEqual({
      saved: [
        { status: 'updated', id: '1' },
        { status: 'added', id: '2' },
      ],
    })
  })

  it('adds next year’s the same when it comes before this year’s in the call', async () => {
    await flows().saveFollowUps(SCOUT, [rates()])
    expect(
      await flows().saveFollowUps(SCOUT, [
        rates({ nextLook: '2028-12-01' }),
        { id: '1', status: 'handled' },
      ]),
    ).toEqual({
      saved: [
        { status: 'added', id: '2' },
        { status: 'updated', id: '1' },
      ],
    })
    expect(store.rows).toMatchObject([{ status: 'handled' }, { status: 'open' }])
  })

  it.each([
    ['an item no visitor can read', rates({ item: DRAFT }), 'no-item'],
    ['a follow-up not on the list', { id: '99', status: 'handled' as const }, 'no-follow-up'],
  ])('keeps none when one names %s, and says which', async (_what, bad, refused) => {
    expect(await flows().saveFollowUps(SCOUT, [rates(), bad])).toEqual({ refused, entry: 1 })
    expect(store.rows).toEqual([])
  })
})

describe('the hourly match with the timelines', () => {
  const day = (label: string, title: string, extra = {}) => ({
    label,
    title,
    done: false,
    link: null,
    days: { lookOn: '2027-01-12', until: '2027-01-12' },
    ...extra,
  })
  const timelines = (...milestones: PublishedTimeline['milestones']): PublishedTimeline[] => [
    { ...POST, path: '/posts/road-work', milestones },
  ]
  const upkeep = (...reads: (() => Promise<PublishedTimeline[]>)[]) =>
    followUpUpkeep(store, reads, 'https://example.test', clock)
  const reading = (found: PublishedTimeline[]) => async () => found

  it('adds each area’s new dates, and changes nothing the next hour', async () => {
    const news = reading(timelines(day('Jan 12', 'The vote'), day('Mar 1', 'Work starts')))
    const events = reading([
      { collection: 'events', id: '3', path: '/events/fair', milestones: [day('May 1', 'Fair')] },
    ])
    expect(await upkeep(news, events).syncTimelines()).toEqual({
      added: 3,
      corrected: 0,
      removed: 0,
    })
    expect(await upkeep(news, events).syncTimelines()).toEqual({
      added: 0,
      corrected: 0,
      removed: 0,
    })
  })

  it('lets go of a date changed or marked done, and never of one that was added', async () => {
    await flows().saveFollowUps(SCOUT, [rates()])
    const before = reading(timelines(day('Jan 12', 'The vote'), day('Mar 1', 'Work starts')))
    await upkeep(before).syncTimelines()
    const after = reading(
      timelines(day('Jan 26', 'The vote'), day('Mar 1', 'Work starts', { done: true })),
    )
    expect(await upkeep(after).syncTimelines()).toEqual({ added: 1, corrected: 0, removed: 2 })
    expect(store.rows.map(({ check }) => check)).toEqual([
      'Are the 2028 rates out?',
      'Jan 26: The vote',
    ])
  })

  it('keeps one someone handled handled, and a day someone set', async () => {
    const same = reading(timelines(day('Jan 12', 'The vote'), day('Mar 1', 'Work starts')))
    await upkeep(same).syncTimelines()
    await flows().saveFollowUps(SCOUT, [
      { id: '1', status: 'handled' },
      { id: '2', nextLook: '2027-04-01' },
    ])
    await upkeep(same).syncTimelines()
    expect(store.rows).toMatchObject([{ status: 'handled' }, { nextLook: '2027-04-01' }])
  })

  it('follows a corrected link, and leaves what someone wrote on the row', async () => {
    const link = 'https://city.example/meeting'
    await upkeep(reading(timelines(day('Jan 12', 'The vote')))).syncTimelines()
    await flows().saveFollowUps(SCOUT, [{ id: '1', nextLook: '2027-01-14', note: 'Put off.' }])
    const now = reading(timelines(day('Jan 12', 'The vote', { link })))
    expect(await upkeep(now).syncTimelines()).toEqual({ added: 0, corrected: 1, removed: 0 })
    expect(store.rows).toMatchObject([
      { lookAt: link, nextLook: '2027-01-14', note: 'Put off.', lastLookedAt: NOW.toISOString() },
    ])
  })

  it('adds the others when the store refuses one, and still fails', async () => {
    const both = reading(timelines(day('Jan 12', 'The vote'), day('Mar 1', 'Work starts')))
    vi.spyOn(store, 'add').mockRejectedValueOnce(new Error('refused'))
    await expect(upkeep(both).syncTimelines()).rejects.toThrow('1 of 3 writes failed')
    expect(store.rows.map(({ check }) => check)).toEqual(['Mar 1: Work starts'])
  })

  it('adds and corrects the others when an old one can’t be removed, and still fails', async () => {
    await upkeep(reading(timelines(day('Jan 12', 'The vote')))).syncTimelines()
    vi.spyOn(store, 'remove').mockRejectedValueOnce(new Error('refused'))
    const after = reading(timelines(day('Jan 26', 'The vote')))
    await expect(upkeep(after).syncTimelines()).rejects.toThrow('1 of 2 writes failed')
    expect(store.rows.map(({ check }) => check)).toEqual([
      'Jan 12: The vote',
      'Jan 26: The vote',
    ])
  })

  it('writes nothing when one area’s timelines can’t be read', async () => {
    const fine = reading(timelines(day('Jan 12', 'The vote')))
    await upkeep(fine).syncTimelines()
    const broken = vi.fn(async () => {
      throw new Error('The events could not be read')
    })
    await expect(upkeep(reading([]), broken).syncTimelines()).rejects.toThrow('could not be read')
    expect(store.rows).toHaveLength(1)
  })

  it('finds an item’s follow-ups and lets go of those alone', async () => {
    await flows().saveFollowUps(SCOUT, [rates(), rates({ item: null })])
    const found = await upkeep().followUpsOf(POST)
    expect(found).toEqual(['1'])
    await upkeep().forget(found)
    expect(store.rows.map(({ id }) => id)).toEqual(['2'])
  })
})
