import { describe, expect, it } from 'vitest'

import { appendDecision } from '@/platform/lib'

import {
  heldDecision,
  LINK_HOLD,
  PUBLISHER_HOLD,
  publishedDecision,
  publishedLineOf,
} from './autoPublish'
import { wasEverLive } from './draftPictures'

/* The lines the site's publisher records on an item (#1976), in fixed words. */

const NOW = new Date('2026-12-15T12:00:00.000Z')

describe('the decision lines', () => {
  const review = { id: '7', reviewer: '11' }

  it('name the review, its reviewer and the time, in fixed words', () => {
    expect(publishedDecision(review, NOW)).toBe(
      "Published by the site's publisher after a separate review (review 7, reviewer account 11, 2026-12-15T12:00:00.000Z).",
    )
    expect(heldDecision(review, [PUBLISHER_HOLD.stale, LINK_HOLD.broken], NOW)).toBe(
      "Kept as a draft by the site's publisher (review 7, 2026-12-15T12:00:00.000Z): the item changed after it was reviewed; a link answers with an error.",
    )
  })

  it('marks a published item as one that was live, so it is never published again as new', () => {
    expect(wasEverLive(publishedDecision(review, NOW))).toBe(true)
    expect(wasEverLive(heldDecision(review, [PUBLISHER_HOLD.stale], NOW))).toBe(false)
  })

  it('finds the published line of this review in a record, and none of another review', () => {
    const line = publishedDecision(review, NOW)
    const record = appendDecision(appendDecision('Held for review.', line), 'Edited by staff.')
    expect(publishedLineOf(record, review)).toBe(line)
    expect(publishedLineOf(record, { id: '70' })).toBeNull()
    expect(publishedLineOf(null, review)).toBeNull()
  })
})
