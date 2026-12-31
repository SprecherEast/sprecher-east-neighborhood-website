import type { ContentForAgents } from '../cms/agentViews'

/** Small agent views in the shape the owners declare, for the tests of this area's own wiring. */
export const CONTENT_FOR_AGENTS: ContentForAgents = [
  { slug: 'events', description: 'Events.', view: ['id', 'title'] },
  { slug: 'posts', description: 'Posts.', view: ['id', 'slug'] },
  { slug: 'categories', description: 'Categories.', view: ['id'] },
]

/**
 * Accounts' two reads as `payload.config.ts` hands them to the MCP options (#1936), for a test in
 * which no access token is checked: no account is an agent's.
 */
export const NO_ACCOUNTS = {
  agentAccounts: () => ({ find: async () => null }),
  findAgentUser: async () => null,
}
