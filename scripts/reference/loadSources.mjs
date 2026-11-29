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
