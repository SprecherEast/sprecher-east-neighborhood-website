// Payload entry: the agent collections (runs, review items, OAuth clients and tokens), the publish
// rule's settings (#1502), the MCP plugin options (#336, #1501), built from the areas' suggestion
// contracts (#1872) with the suggest flow bound to them (#1933), and the run log's retention task
// (#1698), for payload.config.ts. It is
// Payload's composition root, as server.ts is Next.js's (decision 0026 §1.4, the owner's decision
// of 2026-12-12 on #1809): it binds the tools and hooks to the use cases through the area's
// adapter, so they know only the flows port (#1930). Nothing it loads may be server-only, because
// the Payload CLI (migrations, seed) loads it outside Next.js.
import { agentFlows } from './application/runs/agentFlows'
import { suggestionFlows } from './application/suggestions/suggestionFlows'
import { agentReviewItems } from './cms/agentReviewItems'
import { type AgentFlowsFor, flowsOf, type SuggestionFlowsFor } from './cms/flows'
import { createMcpOptions as mcpOptions } from './cms/mcp'
import { intakesOf, type SuggestionStores } from './cms/tools/suggestionStores'
import { agentsAdapter } from './data/adapter'

export { AgentRuns } from './cms/agentRuns'
export { mcpAnswersWhenDone } from './cms/mcpWholeAnswer'
export { OAuthClients } from './cms/oauth/oauthClients'
export { OAuthTokens } from './cms/oauth/oauthTokens'
export { PublishRuleSettings } from './cms/publishRuleSettings'
export { withRunKeepers } from './cms/keepers'
export { runRetentionTask } from './cms/runRetention'

/** The flows of one request: the use cases on that request's run log. */
const flowsFor: AgentFlowsFor = (req) => agentFlows(agentsAdapter.runLogFor(req))

/** What agents report for staff, its hook given only the check that the run is the caller's. */
export const AgentReviewItems = agentReviewItems(flowsOf(flowsFor, ['mayReportOn']))

/**
 * The suggest flow of one request (#1933): the intakes of the areas' suggestion contracts, never
 * their review desks (`intakesOf`), the content base's categories, the publish rule's settings and
 * the run log, each on that request.
 */
const suggestFor =
  (suggestions: SuggestionStores): SuggestionFlowsFor =>
  (req) => {
    const intakes = intakesOf(suggestions)
    return suggestionFlows({
      runLog: agentsAdapter.runLogFor(req),
      suggestions: { posts: intakes.posts(req), events: intakes.events(req) },
      categories: agentsAdapter.categories(req.payload),
      settings: agentsAdapter.publishRuleSettings(req.payload),
    })
  }

/** The MCP plugin's options, with the tools bound to this area's flows. */
export const createMcpOptions = ({ suggestions }: { suggestions: SuggestionStores }) =>
  mcpOptions({ suggestions, flowsFor, suggestFor: suggestFor(suggestions) })
