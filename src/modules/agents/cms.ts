// Payload entry: the agent collections (runs, review items, OAuth clients and tokens), the publish
// rule's settings (#1502), the MCP plugin options (#336, #1501), built from the areas' suggestion
// contracts (#1872) with the suggest flow bound to them (#1933), and the run log's keeper hooks and
// retention task (#1698), which read what is published through the same contracts (#1874), for
// payload.config.ts. It is
// Payload's composition root, as server.ts is Next.js's (decision 0026 §1.4, the owner's decision
// of 2026-12-12 on #1809): it binds the tools and hooks to the use cases through the area's
// adapter, so they know only the flows port (#1930). Nothing it loads may be server-only, because
// the Payload CLI (migrations, seed) loads it outside Next.js.
import { agentFlows } from './application/runs/agentFlows'
import { suggestionFlows } from './application/suggestions/suggestionFlows'
import { agentReviewItems } from './cms/agentReviewItems'
import { type AgentFlowsFor, flowsOf, type SuggestionFlowsFor } from './cms/flows'
import { withRunKeepers as keepersOn } from './cms/keepers'
import { createMcpOptions as mcpOptions } from './cms/mcp'
import { createRunRetentionTask as retentionOn } from './cms/runRetention'
import { intakesOf, publishedOf, type SuggestionStores } from './cms/tools/suggestionStores'
import { agentsAdapter } from './data/adapter'

export { AgentRuns } from './cms/agentRuns'
export { mcpAnswersWhenDone } from './cms/mcpWholeAnswer'
export { OAuthClients } from './cms/oauth/oauthClients'
export { OAuthTokens } from './cms/oauth/oauthTokens'
export { PublishRuleSettings } from './cms/publishRuleSettings'

/** The areas' suggestion contracts, as `payload.config.ts` passes them to each part built here. */
type Contracts = { suggestions: SuggestionStores }

/** The flows of one request: the use cases on that request's run log. */
const flowsFor: AgentFlowsFor = (req) => agentFlows(agentsAdapter.runLogFor(req))

/**
 * What agents report for staff, its hook given only the check that the run is the caller's, and
 * its keeper refresh only the contracts' published reads (`publishedOf`, #1874).
 */
export const createAgentReviewItems = ({ suggestions }: Contracts) =>
  agentReviewItems(flowsOf(flowsFor, ['mayReportOn']), publishedOf(suggestions))

/**
 * Adds the run log's keeper refresh to events or posts (#1698), reading what is published only
 * through the contracts' published reads, never their intakes or review desks (#1874).
 */
export const withRunKeepers = ({ suggestions }: Contracts) => keepersOn(publishedOf(suggestions))

/** The run log's hourly retention task, with the same published reads alone (#1874). */
export const createRunRetentionTask = ({ suggestions }: Contracts) =>
  retentionOn(publishedOf(suggestions))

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
export const createMcpOptions = ({ suggestions }: Contracts) =>
  mcpOptions({ suggestions, flowsFor, suggestFor: suggestFor(suggestions) })
