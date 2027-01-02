import { describeFollowUpsContract } from './followUpsContract'
import { inMemoryFollowUps } from './inMemoryFollowUps'

/** The in-memory fake against the follow-ups' storage contract. */
describeFollowUpsContract('the in-memory fake', async () => {
  const post = { collection: 'posts', id: '7' } as const
  const hiddenEvent = { collection: 'events', id: '8' } as const
  const store = inMemoryFollowUps([
    { ...post, title: 'Road work', path: '/posts/road-work', published: true },
    { ...hiddenEvent, title: 'Hidden', path: '/events/hidden', published: false },
  ])
  return { store, post, hiddenEvent }
})
