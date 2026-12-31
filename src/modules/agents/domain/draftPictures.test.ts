import { describe, expect, it } from 'vitest'

import { draftPicturesDecision, mayPlaceDraftPictures, wasEverLive } from './draftPictures'
import { onRequestDecision, takenBackDecision, type ItemState } from './publishOnRequest'
import { describeDecision } from './publishRule'
import { revisionPublishedDecision } from './revision'

/** Pictures on a draft its own run filed (#2044): which drafts qualify, and the line recorded. */

const at = new Date('2026-12-14T08:00:00.000Z')
const waiting: ItemState = {
  liveStatus: 'draft',
  moderationStatus: 'suggested',
  title: 'Book sale',
  publishDecision: 'Kept as a draft for review.',
  previousDecision: null,
  previousVersionKnown: true,
}

describe('mayPlaceDraftPictures', () => {
  it('allows a waiting suggestion by its exact title that was never live', () => {
    expect(mayPlaceDraftPictures(waiting, 'Book sale')).toBe(true)
    expect(mayPlaceDraftPictures({ ...waiting, publishDecision: null }, ' Book sale ')).toBe(true)
  })

  it('refuses a missing item, another title, a live item and one no longer waiting', () => {
    expect(mayPlaceDraftPictures(null, 'Book sale')).toBe(false)
    expect(mayPlaceDraftPictures(waiting, 'Book fair')).toBe(false)
    expect(mayPlaceDraftPictures({ ...waiting, liveStatus: 'published' }, 'Book sale')).toBe(false)
    expect(mayPlaceDraftPictures({ ...waiting, moderationStatus: 'approved' }, 'Book sale')).toBe(
      false,
    )
  })

  it('refuses a draft whose record shows it was published or taken back, on any line', () => {
    for (const line of [
      onRequestDecision(3, at),
      takenBackDecision(3, at),
      revisionPublishedDecision(3, at),
      describeDecision({ publish: true, reasons: [] }),
    ]) {
      const publishDecision = `Kept as a draft for review.\n${line}\nPictures set by x.`
      expect(mayPlaceDraftPictures({ ...waiting, publishDecision }, 'Book sale')).toBe(false)
    }
  })
})

describe('wasEverLive', () => {
  it('reads every line, spaces at its start aside, and nothing in an empty record', () => {
    expect(wasEverLive(`Kept.\n  ${takenBackDecision(3, at)}`)).toBe(true)
    expect(wasEverLive(describeDecision({ publish: false, reasons: ['x'] }))).toBe(false)
    expect(wasEverLive(null)).toBe(false)
  })
})

describe('draftPicturesDecision', () => {
  it('names the filing agent account, the time, the cover and the pictures in the text', () => {
    expect(draftPicturesDecision(5, at, ['a', 'b'])).toBe(
      'Pictures set by the AI agent that filed it (agent account 5, ' +
        '2026-12-14T08:00:00.000Z): cover a; in the text: b.',
    )
  })

  it('never reads as a publish, a take-back or a picture set on the owner’s word', () => {
    const line = draftPicturesDecision(5, at, ['a'])
    expect(wasEverLive(line)).toBe(false)
    expect(line).not.toMatch(/on request/)
  })
})
