import { describe, expect, it } from 'vitest'

import { timelineDatesFrom } from './publishedTimeline'

const added = '2026-03-01T12:00:00.000Z'

describe('the day an item’s dates are read from', () => {
  it('is the day it was added, also when saving it renewed its publish date', () => {
    expect(timelineDatesFrom({ createdAt: added })).toBe(added)
    expect(timelineDatesFrom({ createdAt: added, publishedAt: null })).toBe(added)
    const renewed = '2027-01-02T12:00:00.000Z'
    expect(timelineDatesFrom({ createdAt: added, publishedAt: renewed })).toBe(added)
  })

  it('is the day it was published when that is earlier, as for an item brought over', () => {
    const publishedAt = '2025-11-20T12:00:00.000Z'
    expect(timelineDatesFrom({ createdAt: added, publishedAt })).toBe(publishedAt)
  })
})
