import { describe, expect, it } from 'vitest'

import { differingFields, sharedDraft } from './suggestionFields'

describe('sharedDraft', () => {
  it('reads the last current day as a calendar day, and none when it is empty (#2206)', () => {
    expect(sharedDraft({ activeUntil: '2026-12-26T12:00:00.000Z' }).currentUntil).toBe('2026-12-26')
    expect(sharedDraft({ activeUntil: null }).currentUntil).toBeNull()
    expect(sharedDraft({}).currentUntil).toBeNull()
  })
})

/** Which fields of two stored versions differ (#2208); on real versions, the desk's contract suite. */
describe('differingFields', () => {
  const live = {
    id: 1,
    _status: 'published',
    updatedAt: '2026-12-28T00:00:00.000Z',
    publishDecision: 'Filed.',
    title: 'Skating',
    venue: 'Door Creek',
    content: { root: { children: [{ text: '$5' }] } },
    categories: [3, 4],
    meta: { title: null, description: 'Skate.' },
  }

  it('names every field that changed, one the bindings don’t map and the SEO tab’s too', () => {
    const latest = {
      ...live,
      venue: 'Elsewhere',
      content: { root: { children: [{ text: '$6' }] } },
      categories: [4, 3],
      meta: { ...live.meta, title: 'Skate' },
      activeUntil: '2026-12-31',
    }
    expect(differingFields(live, latest)).toEqual([
      'venue',
      'content',
      'categories',
      'meta.title',
      'activeUntil',
    ])
  })

  it('leaves out what every save writes, an equal copy, and an empty field that was missing', () => {
    const { venue: _venue, ...withoutVenue } = { ...structuredClone(live), venue: null }
    expect(
      differingFields(
        { ...live, venue: null },
        { ...withoutVenue, _status: 'draft', updatedAt: 'later', publishDecision: 'Revised.' },
      ),
    ).toEqual([])
  })
})
