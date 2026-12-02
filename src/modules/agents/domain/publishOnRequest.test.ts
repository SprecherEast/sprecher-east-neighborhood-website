import { describe, expect, it } from 'vitest'

import {
  appendDecision,
  canPublish,
  canTakeBack,
  type ItemState,
  ON_REQUEST_PREFIX,
  onRequestDecision,
  TAKE_BACK_WINDOW_MS,
  takenBackDecision,
} from './publishOnRequest'

/** Publishing on the owner's word (#1659): which named items qualify. */

const held: ItemState = {
  liveStatus: 'draft',
  moderationStatus: 'suggested',
  title: 'Holiday trash pickup',
  publishDecision: null,
  updatedAt: '2026-12-01T20:00:00.000Z',
}
const at = new Date('2026-12-02T08:00:00.000Z')
const live: ItemState = {
  ...held,
  liveStatus: 'published',
  moderationStatus: 'approved',
  publishDecision: appendDecision('Kept as a draft: the switch is off.', onRequestDecision(7, at)),
  updatedAt: '2026-12-02T08:00:00.040Z',
}
const later = (ms: number) => new Date(at.getTime() + ms).toISOString()

describe('canPublish', () => {
  it('accepts a held suggestion named by its exact title, spaces at the ends aside', () => {
    expect(canPublish(held, 'Holiday trash pickup')).toBe(true)
    expect(canPublish(held, '  Holiday trash pickup ')).toBe(true)
  })

  it.each([
    ['a missing item', null, 'Holiday trash pickup'],
    ['another title', held, 'Holiday trash pickup!'],
    ['another case', held, 'holiday trash pickup'],
    ['staff content', { ...held, moderationStatus: null }, 'Holiday trash pickup'],
    ['an approved item', { ...held, moderationStatus: 'approved' }, 'Holiday trash pickup'],
    ['a rejected item', { ...held, moderationStatus: 'rejected' }, 'Holiday trash pickup'],
    ['a live item', { ...held, liveStatus: 'published' }, 'Holiday trash pickup'],
    ['a title that is not text', { ...held, title: 42 }, '42'],
  ])('refuses %s', (_, item, title) => {
    expect(canPublish(item as ItemState | null, title)).toBe(false)
  })
})

describe('canTakeBack', () => {
  it('accepts a live item this tool published, whatever was recorded before', () => {
    expect(canTakeBack(live, 'Holiday trash pickup')).toBe(true)
    expect(
      canTakeBack({ ...live, updatedAt: later(TAKE_BACK_WINDOW_MS) }, 'Holiday trash pickup'),
    ).toBe(true)
  })

  it('refuses one saved again since, as when staff edit or publish it again', () => {
    expect(
      canTakeBack({ ...live, updatedAt: later(TAKE_BACK_WINDOW_MS + 1) }, 'Holiday trash pickup'),
    ).toBe(false)
  })

  it.each([
    ['a missing item', null],
    ['an item staff published', { ...live, publishDecision: null }],
    [
      'an item the publish rule published',
      { ...live, publishDecision: 'Published by the publish rule: every condition held.' },
    ],
    ['an item not live', { ...live, liveStatus: 'draft' }],
    [
      'an item taken back',
      { ...live, liveStatus: 'draft', publishDecision: takenBackDecision(7, at) },
    ],
    [
      'an item whose newest decision is not a publish on request',
      { ...live, publishDecision: appendDecision(live.publishDecision, takenBackDecision(7, at)) },
    ],
    ['an item with no save time', { ...live, updatedAt: null }],
  ])('refuses %s', (_, item) => {
    expect(canTakeBack(item as ItemState | null, 'Holiday trash pickup')).toBe(false)
  })

  it('refuses another title', () => {
    expect(canTakeBack(live, 'Other')).toBe(false)
  })
})

describe('the recorded decision', () => {
  it('names the agent account and the time', () => {
    expect(onRequestDecision(7, at)).toBe(
      `${ON_REQUEST_PREFIX} (agent account 7, 2026-12-02T08:00:00.000Z).`,
    )
  })

  it('keeps what was recorded before, one decision per line', () => {
    expect(appendDecision(null, 'B')).toBe('B')
    expect(appendDecision('  ', 'B')).toBe('B')
    expect(appendDecision('A\n', 'B')).toBe('A\nB')
  })
})
