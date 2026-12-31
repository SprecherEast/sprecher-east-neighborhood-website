import type { AgentRun } from '@/payload-types'
import type { AgentContent } from '@/platform/payload/agentContent'

import type { AgentViews } from '../domain/agentView'
import { AGENT_RUNS } from '../domain/runs'

/**
 * The content of other owners an agent may read, as each owner declares it (#1938): Events its
 * events, News its posts, and the shared content base its categories. All three are named, so
 * `payload.config.ts` can neither leave one out nor offer another collection.
 */
export type ContentForAgents = readonly [
  events: AgentContent<'events'>,
  posts: AgentContent<'posts'>,
  categories: AgentContent<'categories'>,
]

/**
 * Everything of a run an agent needs to resume or read back: its cursors, counts, errors and report,
 * and what the site's publisher decided of the items it filed (#1977). Checked against the
 * generated type, as the owners' views are, and nothing personal: its agent is an id alone.
 */
const RUN_VIEW = [
  'id',
  'runId',
  'agent',
  'agentName',
  'pipelineVersion',
  'repoCommit',
  'status',
  'startedAt',
  'finishedAt',
  'sourcesChecked',
  'counts',
  'errors',
  'cost',
  'report',
  'publisherDecisions',
  'createdAt',
  'updatedAt',
] as const satisfies readonly (keyof AgentRun)[]

/**
 * The fields an agent may see over MCP, per collection (#336): each owner's declared view, and this
 * area's own of its run log. A collection with no view here shows nothing (`domain/agentView.ts`).
 */
export const agentViewsOf = ([events, posts, categories]: ContentForAgents): AgentViews => ({
  events: events.view,
  posts: posts.view,
  categories: categories.view,
  [AGENT_RUNS]: RUN_VIEW,
})
