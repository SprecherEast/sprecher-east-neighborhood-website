import { type AgentContent, REVIEW_QUEUE_VIEW } from '@/platform/payload/agentContent'

/** What an AI agent may read of an event (#1938): what a neighbor sees, and its review state. */
export const eventsForAgents: AgentContent<'events'> = {
  slug: 'events',
  description: 'Published neighborhood events. Suggest new ones with submitSuggestion.',
  view: [
    'id',
    'title',
    'slug',
    'date',
    'timeStart',
    'timeEnd',
    'cancelled',
    'categories',
    'locationType',
    'locationName',
    'locationAddress',
    'mapsUrl',
    'registrationUrl',
    'description',
    ...REVIEW_QUEUE_VIEW,
  ],
}
