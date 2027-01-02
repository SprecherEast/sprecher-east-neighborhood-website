import { toItemId } from '@/platform/payload/storedId'
import {
  bootPayload,
  NO_REVALIDATE,
  paragraph,
  requestAs,
} from '@/platform/payload/testing/inMemoryPayload'

import { describeFollowUpsContract } from '../../testing/followUpsContract'

/** The Payload store against the follow-ups' storage contract (#2284), on in-memory SQLite. */
describeFollowUpsContract('the Payload store', async () => {
  const { payload } = await bootPayload()
  // Loaded after Payload boots: the config reads its environment when it is imported
  const { agentsAdapter } = await import('../adapter')
  const post = await payload.create({
    collection: 'posts',
    data: {
      title: 'Road work',
      slug: 'road-work',
      content: paragraph('Crews start soon.') as never,
      _status: 'published',
    },
    draft: false,
    overrideAccess: true,
    context: NO_REVALIDATE,
  })
  // A second event, so its id is no post's
  const event = (slug: string) =>
    payload.create({
      collection: 'events',
      data: { title: 'Hidden', slug, date: '2027-05-01T00:00:00.000Z', _status: 'draft' },
      overrideAccess: true,
      context: NO_REVALIDATE,
    })
  await event('first')
  const hidden = await event('hidden')
  return {
    store: agentsAdapter.followUpsFor(await requestAs(payload)),
    post: { collection: 'posts', id: toItemId(post.id) },
    hiddenEvent: { collection: 'events', id: toItemId(hidden.id) },
  }
})
