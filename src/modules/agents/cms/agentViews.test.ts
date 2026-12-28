import { describe, expect, it } from 'vitest'

import { toAgentView } from '../domain/agentView'
import { AGENT_RUNS } from '../domain/runs'
import { CONTENT_FOR_AGENTS } from '../testing/contentForAgents'
import { agentViewsOf } from './agentViews'

/* Every field the real views hold is pinned in `src/payload.config.agentViews.test.ts` (#1938). */
describe('the agent views', () => {
  const views = agentViewsOf(CONTENT_FOR_AGENTS)

  it('are the ones the owners declare, and this area’s own of its run log', () => {
    expect(views).toEqual({
      events: ['id', 'title'],
      posts: ['id', 'slug'],
      categories: ['id'],
      [AGENT_RUNS]: expect.arrayContaining(['runId', 'sourcesChecked', 'report']),
    })
  })

  it('show nothing of a field or a collection no owner declares', () => {
    const doc = { id: 1, title: 'Park cleanup', email: 'ana@example.com' }
    expect(toAgentView(views, 'events', doc)).toEqual({ id: 1, title: 'Park cleanup' })
    expect(toAgentView(views, 'users', doc)).toEqual({})
  })
})
