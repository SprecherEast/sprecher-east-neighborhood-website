import { describe, expect, it } from 'vitest'

import { announcementsOf } from '@/platform/payload/testing/announcements'

import { createEvents } from './events'

// The adapter at the app edge turns these into the event's page, the listings and the strip (#1765)
describe('createEvents', () => {
  it('announces a published save, a take-back and a delete as an event, by slug', () => {
    const event = { area: 'events', type: 'event' }

    expect(announcementsOf((contentChanged) => createEvents({ contentChanged }))).toEqual({
      published: [{ ...event, id: 'potluck', itemId: '7' }],
      renamed: [{ ...event, id: 'potluck', previousId: 'old-potluck', itemId: '7' }],
      takenBack: [{ ...event, id: 'potluck' }],
      draft: [],
      seed: [],
      deleted: [{ ...event, id: 'potluck' }],
    })
  })
})
