/**
 * Loads what the generator reads from the running code: the Payload config and the MCP plugin
 * options (#1638).
 *
 * The config is loaded first, and whole, before the agent tools module. Loading that module first
 * reaches `@payloadcms/richtext-lexical` before anything has loaded the Lexical packages, and Node
 * 20 then sometimes never finishes evaluating them: each Lexical `.node.mjs` file awaits a dynamic
 * import of its `.dev.mjs` twin, and many of them start at once. On Node 20.20.0 that import hung
 * in 9 of 12 plain `node` runs with no `tsx` involved; loading `lexical` first made 10 of 10 pass.
 * Node 22 never hangs. Loading the config first reaches Lexical in the order that works.
 */
export async function loadSources({ importConfig, importAgents, step }) {
  step('loading the Payload config')
  const config = await importConfig()
  step('loading the AI agent tools module')
  const { mcpOptions } = await importAgents()
  return { config, mcpOptions }
}

/** The suggestion contracts and Accounts' reads, left unbound: describing the tools never calls them. */
const unbound = () => {
  throw new Error('The reference generator describes the AI agent tools and never runs one.')
}

/**
 * The AI agent tools module's MCP plugin options, built as `payload.config.ts` builds them, from
 * the areas' suggestion contracts (#1872), which no description reaches, and what each owner lets
 * an agent read of its content (#1938), whose words the pages show.
 */
export async function importAgentOptions() {
  const { createMcpOptions } = await import('../../src/modules/agents/cms.ts')
  const { eventsForAgents } = await import('../../src/modules/events/cms.ts')
  const { postsForAgents } = await import('../../src/modules/news/cms.ts')
  const { categoriesForAgents } = await import('../../src/platform/payload/categoryAgentView.ts')
  return {
    mcpOptions: createMcpOptions({
      suggestions: { posts: unbound, events: unbound },
      contentForAgents: [eventsForAgents, postsForAgents, categoriesForAgents],
      agentAccounts: unbound,
      findAgentUser: unbound,
    }),
  }
}
