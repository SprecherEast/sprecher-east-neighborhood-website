import { describe, expect, it } from 'vitest'

import { announcementsOf } from '@/platform/payload/testing/announcements'

import { createFaq } from './faq'
import { createResources } from './resources'

// Each lists on one page, refreshed on any save, drafts included; the adapter at the app edge
// turns these into that page and its tag (#1765)
describe.each([
  ['FAQ', createFaq, 'faq'],
  ['resources', createResources, 'resource'],
])('the %s collection', (_name, create, type) => {
  it('announces every save and delete by id, drafts included, and nothing from the seed', () => {
    const entry = [{ area: 'directory', type, id: '7' }]

    expect(announcementsOf((contentChanged) => create({ contentChanged }))).toEqual({
      published: entry,
      renamed: entry,
      takenBack: entry,
      draft: entry,
      seed: [],
      deleted: entry,
    })
  })
})
