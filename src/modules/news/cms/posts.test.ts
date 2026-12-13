import { describe, expect, it } from 'vitest'

import { announcementsOf } from '@/platform/payload/testing/announcements'

import { createPosts } from './posts'

// The adapter at the app edge turns these into the post's page, the listings and the sitemap (#1765)
describe('createPosts', () => {
  it('announces a published save, a take-back and a delete as a post, by slug', () => {
    const post = { area: 'news', type: 'post' }

    expect(announcementsOf((contentChanged) => createPosts({ contentChanged }))).toEqual({
      published: [{ ...post, id: 'potluck', itemId: '7' }],
      renamed: [{ ...post, id: 'potluck', previousId: 'old-potluck', itemId: '7' }],
      takenBack: [{ ...post, id: 'potluck' }],
      draft: [],
      seed: [],
      deleted: [{ ...post, id: 'potluck' }],
    })
  })
})
