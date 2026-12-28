import { type AgentContent, REVIEW_QUEUE_VIEW } from '@/platform/payload/agentContent'

/** What an AI agent may read of a post (#1938): never its authors, nor its rich text. */
export const postsForAgents: AgentContent<'posts'> = {
  slug: 'posts',
  description: 'Published neighborhood news posts. Suggest new ones with submitSuggestion.',
  view: [
    'id',
    'title',
    'slug',
    'categories',
    'publishedAt',
    // "Current until", the last day it is current news; after it, Past news (#1817)
    'activeUntil',
    'meta',
    ...REVIEW_QUEUE_VIEW,
  ],
}
