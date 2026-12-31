import type { AgentContent } from './agentContent'

/** What an AI agent may read of a category of the shared content base (#1938). */
export const categoriesForAgents: AgentContent<'categories'> = {
  slug: 'categories',
  description:
    'Categories shared by events and posts (parent = the broader category), to file a suggestion under.',
  view: ['id', 'title', 'slug', 'parent'],
}
