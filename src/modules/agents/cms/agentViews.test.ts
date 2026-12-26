import { describe, expect, it } from 'vitest'

import { AGENT_VIEWS } from './agentViews'

describe('what an agent reads of a post', () => {
  // findPosts shows Current until, so an agent can tell current news from Past news (#1817)
  it('includes its Current until date', () => {
    expect(AGENT_VIEWS.posts).toContain('activeUntil')
  })
})
